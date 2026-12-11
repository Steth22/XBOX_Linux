// urax-shell: the UraxOS Console Mode. A fullscreen Qt WebEngine window that runs the UraxOS
// interface and talks to the real system through Bridge (QWebChannel).
//   urax-shell            start (or bring back) Console Mode
//   urax-shell --desktop  PC Mode desktop: wallpaper/icons below windows, taskbar above (layer-shell)
//   urax-shell --dev      run in a window and quit instead of powering off (for development)
//   urax-shell --window <name> [--page p] [file]  one of our app windows (Settings, Files...).
//       When PC Mode is running, the desktop process opens it (one Chromium for the desktop and
//       every UraxOS window instead of one each); otherwise it runs as its own process.
#include "aioverlay.h"
#include "bridge.h"
#include "desktoppad.h"
#include "windows.h"
#include <LayerShellQt/Window>
#include <QScreen>
#include <QShortcut>
#include <QRegion>
#include <QWindow>
#include <QDBusArgument>
#include <QDBusConnection>
#include <QDBusMessage>
#include <QDBusUnixFileDescriptor>
#include <QDateTime>
#include <QImage>
#include <QStandardPaths>
#include <thread>
#include <poll.h>
#include <signal.h>
#include <unistd.h>
#include <QApplication>
#include <QElapsedTimer>
#include <QCloseEvent>
#include <QFile>
#include <QFileInfo>
#include <QHash>
#include <QPointer>
#include <QTimer>
#include <QUrl>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QLocalServer>
#include <QLocalSocket>
#include <QRegularExpression>
#include <QWebChannel>
#include <QWebEnginePage>
#include <QWebEngineProfile>
#include <QWebEngineScript>
#include <QWebEngineScriptCollection>
#include <QWebEngineSettings>
#include <QWebEngineView>

class ShellView : public QWebEngineView {
public:
  Bridge *bridge = nullptr;
  bool appWindow = false;  // --window: an ordinary app window that closes like any other
  bool keepWarm = false;   // Files/Settings: closing hides the window so the next open is instant
protected:
  // Alt+F4 / compositor close requests go to the UI first (it decides what to close).
  void closeEvent(QCloseEvent *e) override {
    if (appWindow && keepWarm) { e->ignore(); hide(); return; }
    if (appWindow) { e->accept(); return; }
    if (qEnvironmentVariableIsSet("URAX_DEV") && e->spontaneous() == false) { e->accept(); return; }
    e->ignore();
    if (bridge) emit bridge->altF4();
  }
};

// A snapshot of the screen as it is now (the game in front), straight from KWin (~50 ms; spectacle
// takes ~3 s on a PS4). KWin allows it for urax-shell through X-KDE-DBUS-Restricted-Interfaces in
// uraxos-shell.desktop. Saved small as a JPEG; returns its file URL, or "" when not possible.
static QString captureScreen() {
  const QImage img = grabScreen();
  if (img.isNull()) return QString();
  const QString dir = QStandardPaths::writableLocation(QStandardPaths::RuntimeLocation);
  const QString path = (dir.isEmpty() ? QStringLiteral("/tmp") : dir) + "/urax-game-snapshot.jpg";
  if (!img.scaled(1280, 720, Qt::KeepAspectRatioByExpanding, Qt::SmoothTransformation).save(path, "JPG", 85)) return QString();
  return QUrl::fromLocalFile(path).toString() + "?t=" + QString::number(QDateTime::currentMSecsSinceEpoch());
}

static QString readFile(const QString &path) {
  QFile f(path);
  return f.open(QIODevice::ReadOnly) ? QString::fromUtf8(f.readAll()) : QString();
}

static void addScript(QWebEnginePage *page, const QString &name, const QString &src, QWebEngineScript::InjectionPoint at) {
  QWebEngineScript s;
  s.setName(name);
  s.setSourceCode(src);
  s.setInjectionPoint(at);
  s.setWorldId(QWebEngineScript::MainWorld);
  s.setRunsOnSubFrames(false);
  page->scripts().insert(s);
}

// Virtual machines usually have no working 3D for Chromium; use software rendering there.
static bool runningInVm() {
  QFile f("/sys/class/dmi/id/sys_vendor");
  if (!f.open(QIODevice::ReadOnly)) return false;
  const QByteArray v = f.readAll().toLower();
  return v.contains("innotek") || v.contains("qemu") || v.contains("vmware") || v.contains("microsoft") || v.contains("oracle");
}

int main(int argc, char *argv[]) {
  if (runningInVm() || qEnvironmentVariableIsSet("URAX_SOFTWARE")) {
    qputenv("QT_QUICK_BACKEND", "software");
    if (!qEnvironmentVariableIsSet("QTWEBENGINE_CHROMIUM_FLAGS")) qputenv("QTWEBENGINE_CHROMIUM_FLAGS", "--disable-gpu");
  }
  // The greeter runs under greetd's confined login context, where Chromium cannot set up
  // its zygote/namespace sandbox and aborts. It only shows bundled local pages (no web
  // content), so it runs without the Chromium sandbox; user sessions keep the sandbox.
  for (int i = 1; i < argc; ++i)
    if (qstrcmp(argv[i], "--greeter") == 0) qputenv("QTWEBENGINE_DISABLE_SANDBOX", "1");
  QApplication::setAttribute(Qt::AA_ShareOpenGLContexts);
  qputenv("QTWEBENGINE_CHROMIUM_FLAGS", qgetenv("QTWEBENGINE_CHROMIUM_FLAGS") + " --autoplay-policy=no-user-gesture-required");
  QApplication app(argc, argv);
  // The AI-at-the-controls frame (started by urax-ai): its own small process, no web engine.
  if (app.arguments().contains("--ai-overlay")) return runAiOverlay(app);
  app.setApplicationName("UraxOS");
  app.setDesktopFileName("uraxos-shell");
  const bool dev = app.arguments().contains("--dev");
  if (dev) qputenv("URAX_DEV", "1");

  const bool desktop = app.arguments().contains("--desktop");
  // --greeter: boot animation + profile picker before login (run by greetd inside cage).
  const bool greeter = !desktop && app.arguments().contains("--greeter");
  // --window <name>: one of the design's PC Mode windows (e.g. settings) as its own normal window.
  QString winName, winPage, winFile;
  {
    const QStringList args = app.arguments();
    const int wi = args.indexOf("--window");
    static const QRegularExpression safeName("^[a-z]{1,24}$");
    if (wi >= 0 && wi + 1 < args.size() && safeName.match(args.at(wi + 1)).hasMatch()) winName = args.at(wi + 1);
    // --page <name>: which page to open first (e.g. a Settings category such as "Bluetooth devices").
    const int pi = args.indexOf("--page");
    static const QRegularExpression safePage("^[A-Za-z][A-Za-z ,&-]{0,40}$");
    if (pi >= 0 && pi + 1 < args.size() && safePage.match(args.at(pi + 1)).hasMatch()) winPage = args.at(pi + 1);
    // --file <path> (or a bare path, as file managers pass it): the file to open (Text Editor, Photos).
    const int fi = args.indexOf("--file");
    QString f = fi >= 0 && fi + 1 < args.size() ? args.at(fi + 1) : QString();
    if (f.isEmpty() && args.size() > 1 && !args.last().startsWith("-") && args.last() != winName && args.last() != winPage) f = args.last();
    if (f.startsWith("file://")) f = QUrl(f).toLocalFile();
    if (!f.isEmpty() && QFileInfo(f).isAbsolute() && QFileInfo::exists(f)) winFile = QFileInfo(f).absoluteFilePath();
  }
  const bool appwin = !desktop && !greeter && !winName.isEmpty();
  if (appwin) app.setDesktopFileName("uraxos-" + winName);
  const QString mode = desktop ? "desktop" : (greeter ? "greeter" : (appwin ? "window" : "console"));
  const QString instance = desktop ? "uraxos-desktop" : (greeter ? "uraxos-greeter" : (appwin ? "uraxos-win-" + winName : "uraxos-shell"))
      // Text Editor and Photos open one window per file, like Windows; the others are single windows.
      + ((winName == "notes" || winName == "photos") ? "-" + QString::number(QCoreApplication::applicationPid()) : QString());

  // Single instance: a second start brings Console Mode back (desktop: does nothing).
  QLocalSocket probe;
  probe.connectToServer(instance);
  if (probe.waitForConnected(2000)) {
    // An app window started again with a page or file passes them on ("open {json}").
    QByteArray msg = "show\n";
    if (appwin && (!winPage.isEmpty() || !winFile.isEmpty()))
      msg = "open " + QJsonDocument(QJsonObject{{"page", winPage}, {"file", winFile}}).toJson(QJsonDocument::Compact) + "\n";
    probe.write(msg);
    probe.waitForBytesWritten(1000);
    return 0;
  }
  // PC Mode is running: let the desktop process open this window (it already has Chromium up,
  // so the window opens faster and costs one page instead of a whole browser). With an older
  // desktop, or none (Console Mode, a VM test), this process opens it itself.
  if (appwin && !qEnvironmentVariableIsSet("URAX_OWN_PROCESS")) {
    QLocalSocket host;
    host.connectToServer("uraxos-desktop");
    if (host.waitForConnected(1500)) {
      host.write("window " + QJsonDocument(QJsonObject{{"name", winName}, {"page", winPage}, {"file", winFile}}).toJson(QJsonDocument::Compact) + "\n");
      host.waitForBytesWritten(1000);
      if (host.waitForReadyRead(3000) && host.readLine().trimmed() == "ok") return 0;
    }
  }
  // Only clear a stale socket. A busy running instance must keep its socket, or a second
  // Console Mode would start next to it.
  if (probe.error() != QLocalSocket::ServerNotFoundError && probe.error() != QLocalSocket::ConnectionRefusedError) return 0;
  QLocalServer::removeServer(instance);
  QLocalServer server;
  server.listen(instance);

  const QString uiDir = qEnvironmentVariable("URAX_UI", "/usr/share/uraxos/ui");
  auto *profile = new QWebEngineProfile(desktop ? "uraxos-desktop" : "uraxos", &app);
  // Desktop: the taskbar. Console: knowing when a launched game's window closes.
  WindowTracker *tracker = (desktop || (!greeter && !appwin)) ? new WindowTracker(&app) : nullptr;

  // One web view = one surface. Console: one fullscreen window.
  // Desktop: "desk" (wallpaper + icons, below all windows) and "bar" (taskbar, Start, flyouts; above windows).
  // Windows opened by the desktop process use the windows' profile (their own storage and
  // page process, so a busy Settings page never stalls the taskbar).
  QWebEngineProfile *winProfile = nullptr;
  struct WinInfo { QString name, page, file; };
  auto makeView = [&](const QString &surface, const WinInfo &w = WinInfo()) {
    const bool isWin = surface == "window";
    QWebEngineProfile *prof = profile;
    if (isWin && desktop) {
      if (!winProfile) winProfile = new QWebEngineProfile("uraxos", &app);
      prof = winProfile;
    }
    auto *page = new QWebEnginePage(prof, &app);
    auto *st = page->settings();
    st->setAttribute(QWebEngineSettings::LocalContentCanAccessFileUrls, true);
    st->setAttribute(QWebEngineSettings::PlaybackRequiresUserGesture, false);
    st->setAttribute(QWebEngineSettings::ShowScrollBars, false);
    st->setAttribute(QWebEngineSettings::FocusOnNavigationEnabled, true);
    auto *view = new ShellView;
    view->setPage(page);
    view->setWindowTitle(surface == "console" ? "UraxOS" : "UraxOS " + surface);
    if (surface == "bar" || surface == "console" || surface == "qm") {
      // Console: see-through, so the Quick Menu floats over a running game (the page paints
      // its own black background everywhere else).
      view->setAttribute(Qt::WA_TranslucentBackground);
      view->setStyleSheet("background:transparent");
      page->setBackgroundColor(Qt::transparent);
    } else {
      view->setStyleSheet("background:#000");
    }
    auto *bridge = new Bridge(view, &app);
    if (tracker && !isWin) bridge->setTracker(tracker);
    view->bridge = bridge;
    auto *channel = new QWebChannel(page);
    channel->registerObject("sys", bridge);
    page->setWebChannel(channel);
    QJsonObject info = Bridge::systemInfo();
    info["mode"] = isWin ? QStringLiteral("window") : mode;
    info["surface"] = surface;
    if (isWin) { info["window"] = w.name; info["page"] = w.page; info["file"] = w.file; }
    const QString sys = QString::fromUtf8(QJsonDocument(info).toJson(QJsonDocument::Compact));
    addScript(page, "qwebchannel", readFile(":/qtwebchannel/qwebchannel.js"), QWebEngineScript::DocumentCreation);
    addScript(page, "urax-bridge", "window.__URAX_SYS=" + sys + ";\n" + readFile(uiDir + "/bridge.js"), QWebEngineScript::DocumentCreation);
    const QString host = isWin ? "/host.js" : desktop ? "/host-pc.js" : (greeter ? "/host-greeter.js" : "/host.js");
    // The Quick Menu over a game (surface "qm") is a page of its own (qm.html), apart from Home.
    if (!greeter && surface != "qm") addScript(page, "urax-common", readFile(uiDir + "/host-common.js"), QWebEngineScript::DocumentReady);
    if (surface != "qm") addScript(page, "urax-i18n", readFile(uiDir + "/host-i18n.js"), QWebEngineScript::DocumentReady);
    if (surface != "qm") addScript(page, "urax-host", readFile(uiDir + host), QWebEngineScript::DocumentReady);
    if (desktop && !isWin) addScript(page, "urax-desk", readFile(uiDir + "/host-desk.js"), QWebEngineScript::DocumentReady);
    if (desktop && !isWin) addScript(page, "urax-deskicons", readFile(uiDir + "/host-deskicons.js"), QWebEngineScript::DocumentReady);
    if (isWin) {
      addScript(page, "urax-files", readFile(uiDir + "/host-files.js"), QWebEngineScript::DocumentReady);
      addScript(page, "urax-taskmgr", readFile(uiDir + "/host-taskmgr.js"), QWebEngineScript::DocumentReady);
      addScript(page, "urax-store", readFile(uiDir + "/host-store.js"), QWebEngineScript::DocumentReady);
      addScript(page, "urax-apps", readFile(uiDir + "/host-apps.js"), QWebEngineScript::DocumentReady);
      addScript(page, "urax-win", readFile(uiDir + "/host-win.js"), QWebEngineScript::DocumentReady);
    }
    // A page process that crashed (or was ended for memory) leaves a blank surface: load again.
    QObject::connect(page, &QWebEnginePage::renderProcessTerminated, view,
                     [page](QWebEnginePage::RenderProcessTerminationStatus st, int) {
      if (st != QWebEnginePage::NormalTerminationStatus) QTimer::singleShot(800, page, [page] { page->triggerAction(QWebEnginePage::Reload); });
    });
    // Memory guard (bug #51): the page process keeps memory it no longer uses (Chromium raster and
    // Blink allocations that are never handed back), so the console page grows the longer it is up.
    // Every 30 s: past the limit, the page reloads, but only when the page itself says nobody
    // would see it (an app in front, or Home untouched for minutes). A fresh page is ~120 MB.
    if (surface == "console") {
      const int limitMb = qEnvironmentVariableIsSet("URAX_PAGE_MEM_MB") ? qEnvironmentVariableIntValue("URAX_PAGE_MEM_MB") : 320;
      auto *guard = new QTimer(view);
      QObject::connect(guard, &QTimer::timeout, page, [page, limitMb] {
        const qint64 pid = page->renderProcessPid();
        QFile f(QString("/proc/%1/smaps_rollup").arg(pid));
        if (pid <= 0 || !f.open(QIODevice::ReadOnly)) return;
        qint64 pssKb = 0;
        for (const QByteArray &line : f.readAll().split('\n'))
          if (line.startsWith("Pss:")) { pssKb = line.mid(4).trimmed().split(' ').value(0).toLongLong(); break; }
        if (pssKb / 1024 < limitMb) return;
        const int mb = int(pssKb / 1024);
        // A plain reload keeps the same page process, and the memory with it (measured): end the
        // process instead; renderProcessTerminated below loads the page again in a fresh one.
        page->runJavaScript(QString("typeof uxCanReload === 'function' && uxCanReload(%1)").arg(mb), [page, mb, pid](const QVariant &ok) {
          if (!ok.toBool() || page->renderProcessPid() != pid) return;
          qInfo("urax-shell: console page at %d MB, restarting it to give the memory back", mb);
          page->runJavaScript("sessionStorage.uxQuietReload = '1'", [pid](const QVariant &) { ::kill(pid_t(pid), SIGKILL); });
        });
      });
      guard->start(30000);
    }
    page->load(QUrl::fromLocalFile(uiDir + (surface == "qm" ? "/qm.html" : "/index.html")));
    return view;
  };

  // An app window (Settings, Files, ...): title, size, F11, close behaviour.
  auto setupWindow = [&](ShellView *view, const QString &name, bool hosted) {
    view->appWindow = true;
    // Files and Settings stay loaded in the background after closing when they run as their
    // own process (starting Qt WebEngine on a PS4 takes seconds). Inside the desktop process a
    // closed window is freed instead: opening it again only loads the page.
    view->keepWarm = !hosted && (name == "files" || name == "settings");
    if (hosted) view->setAttribute(Qt::WA_DeleteOnClose);
    // window.close() in the page (the design window's own Close) closes this window only.
    QObject::connect(view->page(), &QWebEnginePage::windowCloseRequested, view, &QWidget::close);
    static const QHash<QString, QString> titles = {{"settings", "Settings"}, {"files", "Files"}, {"taskmgr", "Task Manager"}, {"store", "Urax Store"},
                                                   {"calc", "Calculator"}, {"notes", "Text Editor"}, {"photos", "Photos"}};
    view->setWindowTitle(titles.value(name, "UraxOS"));
    auto *fullscreen = new QShortcut(QKeySequence(Qt::Key_F11), view);
    fullscreen->setAutoRepeat(false);
    QObject::connect(fullscreen, &QShortcut::activated, view, [view] {
      view->setWindowState(view->windowState() ^ Qt::WindowFullScreen);
    });
    static const QHash<QString, QSize> sizes = {{"calc", QSize(400, 600)}, {"notes", QSize(900, 640)}, {"photos", QSize(1100, 720)}};
    // Never larger than the screen: KWin would otherwise maximize it (it looked full screen).
    QSize want = sizes.value(name, QSize(1280, 760));
    if (auto *scr = QGuiApplication::primaryScreen()) {
      const QSize room = scr->availableGeometry().size() * 0.9;
      want = want.boundedTo(room);
    }
    view->resize(want);
  };

  // Desktop process: the UraxOS windows it hosts (notes/photos: one per file, not reused).
  QHash<QString, QPointer<ShellView>> hosted;
  auto openHosted = [&](const WinInfo &w) {
    const bool perFile = w.name == "notes" || w.name == "photos";
    if (!perFile) {
      if (ShellView *v = hosted.value(w.name)) {
        if (!w.page.isEmpty() || !w.file.isEmpty()) {
          const QString js = QString::fromUtf8(QJsonDocument(QJsonObject{{"page", w.page}, {"file", w.file}}).toJson(QJsonDocument::Compact));
          v->page()->runJavaScript("window.uxOpen && window.uxOpen(" + js + ")");
        }
        v->showNormal();
        v->raise();
        v->activateWindow();
        return;
      }
    }
    ShellView *v = makeView("window", w);
    setupWindow(v, w.name, true);
    // The page, its bridge and channel belong to the application: free them with the window.
    QWebEnginePage *pg = v->page();
    Bridge *br = v->bridge;
    QObject::connect(v, &QObject::destroyed, &app, [pg, br] { br->deleteLater(); pg->deleteLater(); });
    if (!perFile) hosted.insert(w.name, v);
    // Wayland reads the app id ("uraxos-settings": taskbar icon and grouping) when the window
    // is first shown; this process's own id is put back right after.
    const QString own = QGuiApplication::desktopFileName();
    QGuiApplication::setDesktopFileName("uraxos-" + w.name);
    v->show();
    QGuiApplication::setDesktopFileName(own);
    v->raise();
    v->activateWindow();
    v->setFocus();
  };

  QList<ShellView *> views;
  ShellView *qmView = nullptr;  // Console Mode: the Quick Menu over a game, its own surface
  if (desktop) {
    const QSize scr = app.primaryScreen()->size();
    auto *desk = makeView("desk"), *bar = makeView("bar");
    auto *pad = new DesktopPad(tracker, bar);
    bar->bridge->setDesktopPad(pad);
    QObject::connect(pad, &DesktopPad::startMenuRequested, bar, [bar] {
      if (!bar->isVisible()) return;
      bar->activateWindow();
      bar->setFocus();
      bar->page()->runJavaScript("window.uxCommand && window.uxCommand('start')");
    });
    desk->winId();
    bar->winId();
    if (auto *ls = LayerShellQt::Window::get(desk->windowHandle())) {
      ls->setLayer(LayerShellQt::Window::LayerBackground);
      ls->setAnchors({LayerShellQt::Window::AnchorTop, LayerShellQt::Window::AnchorBottom,
                      LayerShellQt::Window::AnchorLeft, LayerShellQt::Window::AnchorRight});
      ls->setExclusiveZone(-1);
      // Keys for the desktop icons (Del, F2, Ctrl+C/V...) when the desktop is clicked.
      ls->setKeyboardInteractivity(LayerShellQt::Window::KeyboardInteractivityOnDemand);
      ls->setScope("uraxos-desk");
    }
    if (auto *ls = LayerShellQt::Window::get(bar->windowHandle())) {
      ls->setLayer(LayerShellQt::Window::LayerTop);
      ls->setAnchors({LayerShellQt::Window::AnchorBottom, LayerShellQt::Window::AnchorLeft, LayerShellQt::Window::AnchorRight});
      ls->setExclusiveEdge(LayerShellQt::Window::AnchorBottom);
      ls->setExclusiveZone(48);
      ls->setKeyboardInteractivity(LayerShellQt::Window::KeyboardInteractivityOnDemand);
      ls->setScope("uraxos-bar");
    }
    desk->resize(scr);
    bar->resize(scr);
    bar->windowHandle()->setMask(QRegion(0, scr.height() - 48, scr.width(), 48));
    desk->show();
    bar->show();
    // The resolution can change at any time (display settings, a VM window being resized):
    // both surfaces follow it, or the taskbar stays at the old size in the middle of the screen.
    auto fitToScreen = [desk, bar](const QSize &size) {
      desk->resize(size);
      bar->resize(size);
      bar->windowHandle()->setMask(QRegion(0, size.height() - 48, size.width(), 48));
    };
    QObject::connect(app.primaryScreen(), &QScreen::geometryChanged, bar, [fitToScreen](const QRect &g) { fitToScreen(g.size()); });
    // Keep the taskbar out of fullscreen applications and Console Mode.
    QObject::connect(tracker, &WindowTracker::changed, bar, [tracker, bar, fitToScreen] {
      const bool hideBar = tracker->hasVisible("uraxos-shell") || tracker->hasActiveFullscreen();
      if (hideBar == bar->isHidden()) return;
      if (hideBar) bar->hide();
      else {
        fitToScreen(qApp->primaryScreen()->size());
        bar->show();
      }
    });
    views << desk << bar;
  } else if (appwin) {
    auto *view = makeView("window", WinInfo{winName, winPage, winFile});
    setupWindow(view, winName, false);
    if (!(view->keepWarm && app.arguments().contains("--preload"))) { view->show(); view->setFocus(); }
    views << view;
  } else {
    auto *view = makeView("console");
    if (dev) view->resize(1600, 900), view->show(); else view->showFullScreen();
    view->setFocus();
    // After hide()/show() Qt does not give the web content its keyboard focus back by itself.
    QObject::connect(view->windowHandle(), &QWindow::activeChanged, view, [view] {
      if (!view->windowHandle()->isActive()) return;
      view->activateWindow();
      view->setFocus(Qt::ActiveWindowFocusReason);
      if (auto *p = view->focusProxy()) p->setFocus(Qt::ActiveWindowFocusReason);
      view->page()->runJavaScript("window.focus()");
    });
    views << view;
    // The Quick Menu over a game (owner decision 2026-12-11): a see-through layer-shell surface
    // of its own above everything, loaded once and kept hidden, so the PS button opens it at
    // once and the game keeps running, visible, under it. It takes the keyboard while shown
    // (the game loses focus, so it stops reading the controller).
    if (!dev && !greeter) {
      qmView = makeView("qm");
      qmView->winId();
      if (auto *ls = LayerShellQt::Window::get(qmView->windowHandle())) {
        ls->setLayer(LayerShellQt::Window::LayerOverlay);
        ls->setAnchors({LayerShellQt::Window::AnchorTop, LayerShellQt::Window::AnchorBottom,
                        LayerShellQt::Window::AnchorLeft, LayerShellQt::Window::AnchorRight});
        ls->setExclusiveZone(-1);
        ls->setKeyboardInteractivity(LayerShellQt::Window::KeyboardInteractivityExclusive);
        ls->setScope("uraxos-qm");
      }
      qmView->resize(app.primaryScreen()->size());
      // Shown only once its page is loaded; a crashed page process hides it (it reloads by itself),
      // so a blank overlay never holds the keyboard.
      qmView->setProperty("qmReady", false);
      QObject::connect(qmView->page(), &QWebEnginePage::loadStarted, qmView, [qmView] {
        qmView->setProperty("qmReady", false);  // a reload: never leave a blank overlay up
        qmView->hide();
      });
      QObject::connect(qmView->page(), &QWebEnginePage::loadFinished, qmView, [qmView](bool ok) { qmView->setProperty("qmReady", ok); });
      QObject::connect(qmView->page(), &QWebEnginePage::renderProcessTerminated, qmView, [qmView] {
        qmView->setProperty("qmReady", false);
        qmView->hide();
      });
      QObject::connect(app.primaryScreen(), &QScreen::geometryChanged, qmView, [qmView](const QRect &g) { qmView->resize(g.size()); });
    }
  }

  // A surface hidden for a while (the console behind a game, the taskbar during a full-screen
  // game) is frozen: its timers and polling stop and the game gets the PS4's few CPU cores.
  // Shown again, it continues where it was. Chromium only freezes pages that are not visible.
  auto freezeWhenHidden = [](ShellView *v) {
    auto *t = new QTimer(v);
    t->setSingleShot(true);
    t->setInterval(10000);
    QObject::connect(t, &QTimer::timeout, v, [v] {
      if (!v->isVisible() && v->page()->lifecycleState() == QWebEnginePage::LifecycleState::Active)
        v->page()->setLifecycleState(QWebEnginePage::LifecycleState::Frozen);
    });
    v->winId();
    QObject::connect(v->windowHandle(), &QWindow::visibleChanged, v, [v, t](bool shown) {
      if (shown) {
        t->stop();
        if (v->page()->lifecycleState() != QWebEnginePage::LifecycleState::Active)
          v->page()->setLifecycleState(QWebEnginePage::LifecycleState::Active);
      } else t->start();
    });
  };
  if (desktop) freezeWhenHidden(views.value(1));
  else if (!greeter && !appwin) freezeWhenHidden(views.first());
  auto wake = [](ShellView *v) {
    if (v && v->page()->lifecycleState() != QWebEnginePage::LifecycleState::Active)
      v->page()->setLifecycleState(QWebEnginePage::LifecycleState::Active);
  };

  QObject::connect(&server, &QLocalServer::newConnection, [&]() {
    while (auto *c = server.nextPendingConnection()) {
      c->waitForReadyRead(200);
      const QString line = QString::fromUtf8(c->readLine()).trimmed();
      c->deleteLater();
      // "window {name, page, file}" from a urax-shell --window start: open it in this process.
      if (desktop && line.startsWith("window {")) {
        const QJsonObject o = QJsonDocument::fromJson(line.mid(7).toUtf8()).object();
        static const QRegularExpression safeWin("^[a-z]{1,24}$");
        const QString name = o["name"].toString();
        if (!safeWin.match(name).hasMatch()) continue;
        c->write("ok\n");
        c->flush();
        openHosted(WinInfo{name, o["page"].toString(), o["file"].toString()});
        continue;
      }
      // "cmd <name>" (from urax-shell-ctl, bound to keyboard shortcuts like Win+V): hand it to
      // the page. On the desktop it goes to the taskbar surface ("bar").
      if (line.startsWith("cmd ")) {
        static const QRegularExpression safe("^[a-z][a-z0-9-]{0,31}$");
        const QString name = line.mid(4);
        if (!safe.match(name).hasMatch()) continue;
        ShellView *target = desktop ? views.value(1) : views.first();
        wake(target);
        if (target) target->page()->runJavaScript("window.uxCommand && window.uxCommand('" + name + "')");
        continue;
      }
      if (desktop) continue;
      auto *v = views.first();
      // Controller buttons from urax-guide (a game or PC Mode is in front). While Console Mode
      // is on screen the page reads the pad itself, so these are ignored then.
      // Share button (urax-guide resolves the profile's shortcut type): "shot", "capture-save"
      // and "capture-menu" (the Create menu over the game, like guide-hold). "share" = old guide.
      static const QStringList padLines{"guide", "guide-hold", "share", "shot", "capture-save", "capture-menu"};
      if (!appwin && padLines.contains(line)) {
        const bool onScreen = v->isVisible() && v->windowHandle() && v->windowHandle()->isActive();
        // PS button over a game or app: the Quick Menu surface (pressed again: closed). Home and
        // the console page are not touched.
        if (qmView && (line == "guide" || line == "guide-hold")) {
          // One PS gesture can report both a tap and a hold: one toggle per 400 ms.
          static QElapsedTimer qmLast;
          if (qmLast.isValid() && qmLast.elapsed() < 400) continue;
          qmLast.start();
          if (qmView->isVisible()) {
            qmView->page()->runJavaScript("window.qmClose ? qmClose() : 0");
            continue;
          }
          if (!onScreen && qmView->property("qmReady").toBool()) {
            qmView->show();
            qmView->raise();
            qmView->activateWindow();
            qmView->setFocus();
            if (auto *p = qmView->focusProxy()) p->setFocus();
            qmView->page()->runJavaScript("window.qmOpen && qmOpen()");
            continue;
          }
        }
        if (qmView && qmView->isVisible() && line == "capture-menu") {
          qmView->page()->runJavaScript("window.qmClose ? qmClose(true) : 0");
          qmView->hide();
        }  // Create menu needs the screen
        if (onScreen) continue;
        wake(v);
        if (line == "share" || line == "shot" || line == "capture-save") {
          v->page()->runJavaScript(QString("window.uxCapture ? uxCapture('%1') : window.galAddShot && galAddShot()")
                                       .arg(line == "capture-save" ? "save" : "shot"));
          continue;
        }
        // Held over a game or app: a snapshot of it first (the console covers it next), shown
        // behind the Quick Menu (qpOverlay), like a console's menu over the game.
        // The Quick Menu (guide-hold) needs none: the console window is see-through, so the game
        // keeps running live under it. The Create menu still shows the picture it will save.
        const QString snapshot = line == "capture-menu" ? captureScreen() : QString();
        // Tell the page first that this is a menu over the game: its window tidy-up (which
        // minimizes other windows when Home shows) must leave the game alone, or the see-through
        // Quick Menu shows black.
        if (line == "guide" || line == "guide-hold")
          v->page()->runJavaScript("window.uxOverlay = true; window.uxOverlayAt = Date.now();");
        v->showFullScreen();
        v->raise();
        v->activateWindow();
        v->setFocus();
        // Held over a game or app: the Quick Menu over it (qpOverlay), not over Home.
        const QString arg = QString::fromUtf8(QJsonDocument(QJsonArray{snapshot}).toJson(QJsonDocument::Compact));
        // PS button, short or held, over a game: the Quick Menu over it (owner request
        // 2026-12-11). With nothing running, a short press shows Home.
        if (line == "guide-hold" || line == "guide")
          v->page()->runJavaScript("setTimeout(() => window.qpOverlay ? qpOverlay(" + arg + "[0], " +
                                   QString(line == "guide" ? "true" : "false") + ") : window.qpOpen && qpOpen(), 50)");
        else if (line == "capture-menu")
          v->page()->runJavaScript("setTimeout(() => window.uxCapture && uxCapture('menu', " + arg + "[0]), 50)");
        continue;
      }
      if (appwin) {  // a second "open Settings" brings the existing window forward
        if (line.startsWith("open {")) {
          const QJsonObject o = QJsonDocument::fromJson(line.mid(5).toUtf8()).object();
          const QString js = QString::fromUtf8(QJsonDocument(QJsonObject{{"page", o["page"].toString()}, {"file", o["file"].toString()}}).toJson(QJsonDocument::Compact));
          v->page()->runJavaScript("window.uxOpen && window.uxOpen(" + js + ")");
        }
        v->showNormal();
        v->raise();
        v->activateWindow();
        continue;
      }
      // Any other line (a second "urax-shell" start, e.g. Home in the Quick Menu over a game):
      // bring Home forward. The page sleeps while hidden (freezeWhenHidden), so wake it first, or
      // it shows but reads no controller and ignores PS (owner report 2026-12-11).
      if (qmView && qmView->isVisible()) qmView->hide();
      wake(v);
      v->showFullScreen();
      v->raise();
      v->activateWindow();
      v->setFocus();
      if (auto *p = v->focusProxy()) p->setFocus();
    }
  });

  return app.exec();
}
