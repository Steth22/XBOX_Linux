#include "bridge.h"
#include "desktoppad.h"
#include "windows.h"
#include <LayerShellQt/Window>
#include <QRegion>
#include <QWindow>
#include <QtMath>
#include <QDir>
#include <QDirIterator>
#include <QFile>
#include <QFileInfo>
#include <QJsonArray>
#include <QJsonDocument>
#include <QProcess>
#include <QRegularExpression>
#include <QSettings>
#include <QStandardPaths>
#include <QSysInfo>
#include <QThread>
#include <QDateTime>
#include <QWidget>
#include <QApplication>
#include <QSet>
#include <QElapsedTimer>
#include <memory>
#include <QTimer>
#include <unistd.h>
#include <poll.h>
#include <thread>
#include <QDBusArgument>
#include <QDBusConnection>
#include <QDBusMessage>
#include <QDBusUnixFileDescriptor>

static QString shotsDir();
static bool devMode() { return qEnvironmentVariableIsSet("URAX_DEV"); }

Bridge::Bridge(QWidget *window, QObject *parent) : QObject(parent), m_window(window) {}

QString Bridge::run(const QString &program, const QStringList &args, int timeoutMs) {
  QProcess p;
  p.start(program, args);
  if (!p.waitForFinished(timeoutMs)) { p.kill(); return QString(); }
  return QString::fromUtf8(p.readAllStandardOutput()).trimmed();
}

void Bridge::svc(int id, const QString &name, const QString &json) {
  static const QRegularExpression safe("^[a-z][a-z0-9-]{0,31}$");
  if (!safe.match(name).hasMatch()) { emit svcReply(id, "{\"ok\":false,\"error\":\"bad service\"}"); return; }
  auto *p = new QProcess(this);
  connect(p, &QProcess::finished, this, [this, p, id](int code, QProcess::ExitStatus) {
    QString out = QString::fromUtf8(p->readAllStandardOutput()).trimmed();
    if (out.isEmpty()) out = QString("{\"ok\":false,\"error\":\"service exited %1\"}").arg(code);
    emit svcReply(id, out);
    p->deleteLater();
  });
  connect(p, &QProcess::errorOccurred, this, [this, p, id](QProcess::ProcessError e) {
    if (e != QProcess::FailedToStart) return;
    emit svcReply(id, "{\"ok\":false,\"error\":\"service missing\"}");
    p->deleteLater();
  });
  // A hung service must not leave the page waiting forever. Long jobs are exempt: the
  // notifications long-poll, copying/moving files, archives, updates, recording.
  {
    static const QSet<QString> longOps = {"wait", "paste", "compress", "extract", "empty", "update", "import",
                                          "import-photos", "clean", "send", "search", "info"};
    const QString op = QJsonDocument::fromJson(json.toUtf8()).object().value("op").toString();
    if (!longOps.contains(op))
      QTimer::singleShot(120000, p, [p] { if (p->state() != QProcess::NotRunning) p->kill(); });
  }
  // Services are short helper processes the shell runs every few seconds: run them at a lower
  // CPU priority so a game in front never waits for a background check.
  p->setChildProcessModifier([] { if (nice(10) == -1) {} });
  p->start("/usr/libexec/urax/svc/" + name, {});
  p->write(json.toUtf8());
  p->closeWriteChannel();
}

QJsonObject Bridge::systemInfo() {
  QJsonObject o;
  o["user"] = qEnvironmentVariable("USER");
  QString cpu = "CPU";
  QFile f("/proc/cpuinfo");
  if (f.open(QIODevice::ReadOnly)) {
    for (const auto &line : QString::fromUtf8(f.readAll()).split('\n'))
      if (line.startsWith("model name")) { cpu = line.section(':', 1).simplified(); break; }
  }
  int threads = QThread::idealThreadCount();
  qint64 memKb = 0;
  QFile m("/proc/meminfo");
  if (m.open(QIODevice::ReadOnly)) {
    const auto first = QString::fromUtf8(m.readLine());
    memKb = first.section(':', 1).simplified().section(' ', 0, 0).toLongLong();
  }
  o["cpu"] = cpu;
  o["threads"] = threads;
  o["memGB"] = qMax<qint64>(1, qRound(memKb / 1048576.0));
  o["host"] = "UraxOS on Linux " + QSysInfo::kernelVersion();
  return o;
}

void Bridge::quit() {
  if (devMode()) { qApp->quit(); return; }
  QProcess::startDetached("systemctl", {"poweroff"});
}

void Bridge::reboot() {
  if (devMode()) { qApp->quit(); return; }
  QProcess::startDetached("systemctl", {"reboot"});
}

void Bridge::pcMode() {
  m_window->hide();
  QProcess::startDetached("urax-shell", {"--desktop"});  // no-op if the desktop already runs
}

void Bridge::backToConsole() {
  m_window->showFullScreen();
  m_window->raise();
  m_window->activateWindow();
}

void Bridge::launch(const QString &command) {
  // Watch the app's windows: back to Console Mode when the last one closes, or after
  // maxWait seconds if none ever showed. Launchers such as steam://, heroic:// or xdg-open
  // hand the game to another process, so the launcher's own exit says nothing; and when
  // Steam was not running yet, "steam steam://..." keeps running until Steam quits.
  auto done = std::make_shared<bool>(false);
  auto watch = [this, done](int maxWait) {
    if (!m_tracker) return false;
    auto *poll = new QTimer(this);
    auto seen = std::make_shared<bool>(false);
    auto waited = std::make_shared<int>(0);
    connect(poll, &QTimer::timeout, this, [this, poll, seen, waited, done, maxWait] {
      if (*done) { poll->stop(); poll->deleteLater(); return; }
      const int n = m_tracker->appWindows();
      if (n > 0) *seen = true;
      *waited += 1;
      if ((*seen && n == 0) || (!*seen && *waited > maxWait)) {
        *done = true;
        poll->stop();
        poll->deleteLater();
        backToConsole();
      }
    });
    poll->start(1000);
    return true;
  };
  const bool handoff = command.contains("://");
  if (handoff) watch(180);  // Steam may update itself first

  auto *p = new QProcess(this);
  p->setProgram("/bin/sh");
  p->setArguments({"-c", command});
  auto clock = std::make_shared<QElapsedTimer>();
  clock->start();
  connect(p, &QProcess::finished, this, [this, p, clock, command, done, handoff, watch](int code, QProcess::ExitStatus) {
    p->deleteLater();
    if (*done) return;
    if (code == 127 || code == 126) {  // the command is missing or cannot run
      *done = true;
      backToConsole();
      emit launchFailed(command.section(' ', 0, 0));
      return;
    }
    if (handoff) return;  // the window watch decides
    // Quick exit: the app was handed to an already-running process (a second Brave window).
    if (clock->elapsed() < 8000 && watch(45)) return;
    *done = true;
    backToConsole();
  });
  p->start();
  m_window->hide();
}

void Bridge::setVolume(int percent) {
  percent = qBound(0, percent, 100);
  QProcess::startDetached("wpctl", {"set-volume", "@DEFAULT_AUDIO_SINK@", QString::number(percent) + "%"});
  QProcess::startDetached("wpctl", {"set-mute", "@DEFAULT_AUDIO_SINK@", percent == 0 ? "1" : "0"});
}

int Bridge::volume() {
  const auto out = run("wpctl", {"get-volume", "@DEFAULT_AUDIO_SINK@"});   // "Volume: 0.60"
  bool ok = false;
  const double v = out.section(' ', 1, 1).toDouble(&ok);
  return ok ? qRound(v * 100) : 60;
}

void Bridge::setWifi(bool on) { QProcess::startDetached("nmcli", {"radio", "wifi", on ? "on" : "off"}); }

void Bridge::setBt(bool on) {
  // rfkill is restored by systemd-rfkill at boot; bluetoothctl power alone was forgotten.
  QProcess::startDetached("/bin/sh", {"-c", on ? "rfkill unblock bluetooth; sleep 1; bluetoothctl power on" : "bluetoothctl power off; rfkill block bluetooth"});
}

void Bridge::runAsync(const QString &program, const QStringList &args, int timeoutMs,
                      std::function<void(int, const QString &, const QString &, bool)> done, const QByteArray &input) {
  auto *p = new QProcess(this);
  auto timedOut = std::make_shared<bool>(false);
  auto *timer = new QTimer(p);
  timer->setSingleShot(true);
  connect(timer, &QTimer::timeout, p, [p, timedOut] { *timedOut = true; p->kill(); });
  connect(p, &QProcess::finished, this, [p, done, timedOut](int code, QProcess::ExitStatus st) {
    done(st == QProcess::NormalExit ? code : -1, QString::fromUtf8(p->readAllStandardOutput()),
         QString::fromUtf8(p->readAllStandardError()).trimmed(), *timedOut);
    p->deleteLater();
  });
  connect(p, &QProcess::errorOccurred, this, [p, done](QProcess::ProcessError e) {
    if (e != QProcess::FailedToStart) return;
    done(127, QString(), "not installed", false);
    p->deleteLater();
  });
  timer->start(timeoutMs);
  p->start(program, args);
  if (!input.isEmpty()) p->write(input);
  p->closeWriteChannel();
}

// nmcli -t escapes ":" inside a field as "\:". Split on the unescaped ones only.
static QStringList splitTerse(const QString &line) {
  QStringList out;
  QString cur;
  for (int i = 0; i < line.size(); ++i) {
    const QChar c = line[i];
    if (c == QChar('\\') && i + 1 < line.size()) { cur += line[++i]; continue; }
    if (c == QChar(':')) { out << cur; cur.clear(); continue; }
    cur += c;
  }
  out << cur;
  return out;
}

void Bridge::netAsync(int id, bool rescan) {
  runAsync("nmcli", {"-t", "-f", "DEVICE,TYPE,STATE", "device"}, 8000, [this, id, rescan](int, const QString &out, const QString &, bool) {
    QString wired = "none", wifiDev;
    for (const auto &line : out.split('\n')) {
      const auto f = splitTerse(line);
      if (f.size() < 3) continue;
      if (f[1] == "ethernet" && wired != "connected") wired = f[2];
      if (f[1] == "wifi") wifiDev = f[0];
    }
    auto finish = [this, id, wired, wifiDev](const QString &list) {
      QJsonObject o;
      o["wired"] = wired;
      o["wifiDevice"] = !wifiDev.isEmpty();
      QJsonArray nets;
      QString current;
      QSet<QString> seen;
      for (const auto &line : list.split('\n')) {
        const auto f = splitTerse(line);
        if (f.size() < 4 || f[1].isEmpty()) continue;
        if (f[0] == "*") current = f[1];
        if (seen.contains(f[1])) continue;
        seen.insert(f[1]);
        QJsonObject n;
        n["s"] = f[1];
        n["sig"] = qBound(1, f[2].toInt() / 25 + 1, 4);
        n["lock"] = f[3].isEmpty() || f[3] == "--" ? 0 : 1;
        nets.append(n);
      }
      o["current"] = current;
      o["nets"] = nets;
      emit reply(id, QString::fromUtf8(QJsonDocument(o).toJson(QJsonDocument::Compact)));
    };
    if (wifiDev.isEmpty()) { finish(QString()); return; }
    runAsync("nmcli", {"-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY", "device", "wifi", "list", "--rescan", rescan ? "yes" : "auto"}, 20000,
             [finish](int, const QString &list, const QString &, bool) { finish(list); });
  });
}

void Bridge::call(int id, const QString &op, const QString &a, const QString &b) {
  if (op == "net") { netAsync(id, a == "rescan"); return; }
  if (op == "wifi") {
    // The password goes in on stdin (--ask), never on the command line where every
    // profile could read it with ps.
    // Open networks get no --ask: nothing to type, and nmcli's own prompt text ("Password
    // (802-11-wireless-security.psk):") must never be read as an answer.
    QStringList args{"device", "wifi", "connect", a};
    if (!b.isEmpty()) args.prepend("--ask");
    runAsync("nmcli", args, 45000, [this, id](int code, const QString &, const QString &err, bool timedOut) {
      if (timedOut) { emit reply(id, "Took too long to connect"); return; }
      const QString e = err.toLower();
      if (code == 0 && !e.contains("error")) { emit reply(id, "ok"); return; }
      // Only the errors that really mean a refused key (nmcli exit code 4 alone means any
      // activation failure: a driver, DHCP or radio problem must not say "Wrong password").
      if (e.contains("secrets were required") || e.contains("no secrets") || e.contains("4-way handshake") || e.contains("wrong key"))
        emit reply(id, "Wrong password");
      else if (e.contains("no network with ssid")) emit reply(id, "That network is out of range");
      else if (e.contains("dhcp") || e.contains("ip configuration")) emit reply(id, "Connected, but the network gave no address");
      else {
        const QString line = err.trimmed().section('\n', -1).remove(QRegularExpression("^Error:\\s*"));
        emit reply(id, line.isEmpty() ? QString("Could not connect") : "Could not connect: " + line.left(120));
      }
    }, b.isEmpty() ? QByteArray() : (b + "\n").toUtf8());
    return;
  }
  if (op == "shot") {
    // a = "jpg" or "png" (Settings > Captures). KWin first (fast, full size); spectacle if KWin refuses.
    const bool png = a != "jpg";
    const QString path = shotsDir() + "/UraxOS " + QDateTime::currentDateTime().toString("yyyy-MM-dd HH-mm-ss") + (png ? ".png" : ".jpg");
    const QImage img = grabScreen();
    if (!img.isNull() && img.save(path, png ? "PNG" : "JPG", png ? -1 : 92)) { emit reply(id, path); return; }
    runAsync("spectacle", {"--background", "--nonotify", "--fullscreen", "--output", path}, 15000,
             [this, id, path](int, const QString &, const QString &, bool) { emit reply(id, QFile::exists(path) ? path : QString()); });
    return;
  }
  if (op == "vol") {
    runAsync("wpctl", {"get-volume", "@DEFAULT_AUDIO_SINK@"}, 4000, [this, id](int, const QString &out, const QString &, bool) {
      bool ok = false;
      const double v = out.trimmed().section(' ', 1, 1).toDouble(&ok);
      emit reply(id, QString::number(ok ? qRound(v * 100) : -1));
    });
    return;
  }
  emit reply(id, QString());
}

QString Bridge::net() {
  QJsonObject o;
  QString wired = "none", wifiDev;
  for (const auto &line : run("nmcli", {"-t", "-f", "DEVICE,TYPE,STATE", "device"}).split('\n')) {
    const auto f = line.split(':');
    if (f.size() < 3) continue;
    if (f[1] == "ethernet" && wired != "connected") wired = f[2];
    if (f[1] == "wifi") wifiDev = f[0];
  }
  o["wired"] = wired;
  o["wifiDevice"] = !wifiDev.isEmpty();
  QJsonArray nets;
  QString current;
  if (!wifiDev.isEmpty()) {
    const auto out = run("nmcli", {"-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY", "device", "wifi", "list"}, 12000);
    for (const auto &line : out.split('\n')) {
      const auto f = line.split(':');
      if (f.size() < 4 || f[1].isEmpty()) continue;
      QJsonObject n;
      n["s"] = f[1];
      n["sig"] = qBound(1, f[2].toInt() / 25 + 1, 4);
      n["lock"] = f[3].isEmpty() || f[3] == "--" ? 0 : 1;
      if (f[0] == "*") current = f[1];
      nets.append(n);
    }
  }
  o["current"] = current;
  o["nets"] = nets;
  return QString::fromUtf8(QJsonDocument(o).toJson(QJsonDocument::Compact));
}

QString Bridge::wifiConnect(const QString &ssid, const QString &password) {
  QProcess p;
  QStringList args{"device", "wifi", "connect", ssid};
  if (!password.isEmpty()) args << "password" << password;
  p.start("nmcli", args);
  p.waitForFinished(30000);
  return p.exitCode() == 0 ? "ok" : QString::fromUtf8(p.readAllStandardError()).trimmed();
}

// Curated desktop apps that UraxOS shows in its Library, plus every installed Steam game.
QString Bridge::apps() {
  struct App { const char *desktop; const char *name; const char *kind; const char *exec; };
  const App known[] = {
    {"firefox.desktop", "Firefox", "app", "firefox"},
    {"steam.desktop", "Steam", "app", "steam -gamepadui"},
    {"org.kde.dolphin.desktop", "Files", "app", "dolphin"},
    {"org.kde.konsole.desktop", "Terminal", "app", "konsole"},
    {"org.kde.kwrite.desktop", "Text Editor", "app", "kwrite"},
    {"org.kde.gwenview.desktop", "Photos", "app", "gwenview"},
    {"org.kde.plasma-systemmonitor.desktop", "System Monitor", "app", "plasma-systemmonitor"},
    {"systemsettings.desktop", "System Settings", "app", "systemsettings"},
  };
  QJsonArray list;
  const QStringList dirs = {"/usr/share/applications", QDir::homePath() + "/.local/share/flatpak/exports/share/applications",
                            "/var/lib/flatpak/exports/share/applications"};
  for (const auto &a : known) {
    for (const auto &d : dirs) {
      if (QFile::exists(d + "/" + a.desktop)) {
        QJsonObject o{{"n", a.name}, {"k", a.kind}, {"exec", a.exec}, {"src", "local"},
                      {"id", QFileInfo(a.desktop).completeBaseName()}};
        list.append(o);
        break;
      }
    }
  }
  // Flatpak apps (Brave, Discord, ...): add anything exported that we do not already list.
  for (const auto &d : dirs.mid(1)) {
    QDir dir(d);
    for (const auto &fi : dir.entryInfoList({"*.desktop"}, QDir::Files)) {
      QSettings s(fi.absoluteFilePath(), QSettings::IniFormat);
      s.beginGroup("Desktop Entry");
      const QString name = s.value("Name").toString();
      if (name.isEmpty()) continue;
      QJsonObject o{{"n", name}, {"k", "app"}, {"src", "local"}, {"exec", "flatpak run " + fi.completeBaseName()},
                    {"id", fi.completeBaseName()}};
      list.append(o);
    }
  }
  // Apps installed from a downloaded file ("Check Installer": svc/installer).
  {
    QDir dir(QDir::homePath() + "/.local/share/applications");
    static const QRegularExpression codes(" %[fFuUdDnNickvm]");
    for (const auto &fi : dir.entryInfoList({"urax-app-*.desktop"}, QDir::Files)) {
      QFile f(fi.absoluteFilePath());
      if (!f.open(QIODevice::ReadOnly)) continue;
      QString name, exec;
      for (const QString &line : QString::fromUtf8(f.readAll()).split('\n')) {
        if (line.startsWith("Name=") && name.isEmpty()) name = line.mid(5).trimmed();
        else if (line.startsWith("Exec=") && exec.isEmpty()) exec = line.mid(5).trimmed().remove(codes);
      }
      if (name.isEmpty() || exec.isEmpty()) continue;
      list.append(QJsonObject{{"n", name}, {"k", "app"}, {"src", "local"}, {"exec", exec}, {"id", fi.completeBaseName()}});
    }
  }
  // Steam games from every library folder's appmanifest_*.acf.
  QStringList steamApps = {QDir::homePath() + "/.local/share/Steam/steamapps", QDir::homePath() + "/.steam/steam/steamapps",
                            "/var/lib/urax/games/steamapps"};
  // Other drives: Steam lists every library folder in libraryfolders.vdf.
  for (const QString vdf : {QDir::homePath() + "/.local/share/Steam/steamapps/libraryfolders.vdf",
                            QDir::homePath() + "/.steam/steam/steamapps/libraryfolders.vdf"}) {
    QFile lf(vdf);
    if (!lf.open(QIODevice::ReadOnly)) continue;
    static const QRegularExpression pathRe("\"path\"\\s+\"([^\"]+)\"");
    auto pm = pathRe.globalMatch(QString::fromUtf8(lf.readAll()));
    while (pm.hasNext()) {
      const QString p = pm.next().captured(1).replace("\\\\", "\\") + "/steamapps";
      if (!steamApps.contains(p)) steamApps << p;
    }
  }
  QSet<QString> seen;
  const QRegularExpression kv("\"(\\w+)\"\\s+\"([^\"]*)\"");
  for (const auto &sa : steamApps) {
    QDir dir(sa);
    for (const auto &fi : dir.entryInfoList({"appmanifest_*.acf"}, QDir::Files)) {
      QFile f(fi.absoluteFilePath());
      if (!f.open(QIODevice::ReadOnly)) continue;
      QString appid, name; double size = 0;
      auto it = kv.globalMatch(QString::fromUtf8(f.readAll()));
      while (it.hasNext()) {
        auto m = it.next();
        if (m.captured(1) == "appid") appid = m.captured(2);
        else if (m.captured(1) == "name") name = m.captured(2);
        else if (m.captured(1) == "SizeOnDisk") size = m.captured(2).toDouble();
      }
      if (appid.isEmpty() || name.isEmpty() || seen.contains(appid) || name.startsWith("Steamworks") || name.startsWith("Proton")) continue;
      seen.insert(appid);
      QJsonObject o{{"n", name}, {"k", "game"}, {"src", "steam"}, {"sid", appid}, {"gb", qRound(size / 1e8) / 10.0},
                    {"exec", "steam steam://rungameid/" + appid}};
      list.append(o);
    }
  }
  return QString::fromUtf8(QJsonDocument(list).toJson(QJsonDocument::Compact));
}

QImage grabScreen() {
  int fds[2];
  if (pipe(fds) != 0) return QImage();
  QByteArray data;
  std::thread reader([&data, rd = fds[0]] {
    char buf[1 << 16];
    pollfd pf{rd, POLLIN, 0};
    // Never wait for KWin forever: a stuck capture must not freeze the console.
    while (poll(&pf, 1, 3000) > 0) {
      const ssize_t n = read(rd, buf, sizeof buf);
      if (n <= 0) break;
      data.append(buf, n);
    }
    close(rd);
  });
  QDBusMessage reply;
  {  // the message holds its own copy of the pipe's write end: gone before waiting for the end of data
    QDBusMessage call = QDBusMessage::createMethodCall("org.kde.KWin", "/org/kde/KWin/ScreenShot2",
                                                       "org.kde.KWin.ScreenShot2", "CaptureActiveScreen");
    call << QVariantMap{{"native-resolution", true}} << QVariant::fromValue(QDBusUnixFileDescriptor(fds[1]));
    reply = QDBusConnection::sessionBus().call(call, QDBus::Block, 3000);
  }
  close(fds[1]);
  reader.join();
  if (reply.type() != QDBusMessage::ReplyMessage || reply.arguments().isEmpty()) return QImage();
  const QVariantMap r = qdbus_cast<QVariantMap>(reply.arguments().first());
  const int w = r.value("width").toInt(), h = r.value("height").toInt(), stride = r.value("stride").toInt();
  const auto fmt = QImage::Format(r.value("format").toInt());
  if (w <= 0 || h <= 0 || stride <= 0 || data.size() < qsizetype(stride) * h) return QImage();
  return QImage(reinterpret_cast<const uchar *>(data.constData()), w, h, stride, fmt).copy();  // own the pixels
}

static QString shotsDir() {
  const QString d = QStandardPaths::writableLocation(QStandardPaths::PicturesLocation) + "/Screenshots";
  QDir().mkpath(d);
  return d;
}

QString Bridge::screenshot() {
  const QString path = shotsDir() + "/UraxOS " + QDateTime::currentDateTime().toString("yyyy-MM-dd HH-mm-ss") + ".png";
  QProcess p;
  p.start("spectacle", {"--background", "--nonotify", "--fullscreen", "--output", path});
  p.waitForFinished(15000);
  return QFile::exists(path) ? path : QString();
}

QString Bridge::pictures() {
  QJsonArray list;
  QDir dir(shotsDir());
  for (const auto &fi : dir.entryInfoList({"*.png", "*.jpg", "*.jpeg"}, QDir::Files, QDir::Time)) {
    QJsonObject o{{"path", fi.absoluteFilePath()}, {"mtime", fi.lastModified().toMSecsSinceEpoch()}, {"size", fi.size()}};
    list.append(o);
  }
  return QString::fromUtf8(QJsonDocument(list).toJson(QJsonDocument::Compact));
}

// ---------- PC Mode ----------
void Bridge::setTracker(WindowTracker *t) {
  m_tracker = t;
  connect(t, &WindowTracker::changed, this, &Bridge::windowsChanged);
}
void Bridge::spawn(const QString &command) { QProcess::startDetached("/bin/sh", {"-c", command}); }
void Bridge::consoleMode() { QProcess::startDetached("urax-shell", {}); }

void Bridge::hideSelf() { m_window->hide(); }
QString Bridge::windows() { return m_tracker ? m_tracker->json() : QStringLiteral("[]"); }
void Bridge::winToggle(const QString &id) { if (m_tracker) m_tracker->toggle(id); }
void Bridge::winActivate(const QString &id) { if (m_tracker) m_tracker->activate(id); }
void Bridge::winMinimize(const QString &id) { if (m_tracker) m_tracker->minimize(id); }
void Bridge::winMaximize(const QString &id) { if (m_tracker) m_tracker->maximize(id); }
void Bridge::winFullscreen(const QString &id) { if (m_tracker) m_tracker->fullscreen(id); }
void Bridge::winClose(const QString &id) { if (m_tracker) m_tracker->close(id); }
void Bridge::setDesktopPad(DesktopPad *pad) {
  m_desktopPad = pad;
  connect(pad, &DesktopPad::statusChanged, this, &Bridge::controllerChanged);
}
QString Bridge::controllerStatus() const { return m_desktopPad ? m_desktopPad->status() : "unavailable"; }
void Bridge::setController(bool enabled) { if (m_desktopPad) m_desktopPad->setEnabled(enabled); }
void Bridge::showDesktop(bool on) { if (m_tracker) m_tracker->showDesktop(on); }

void Bridge::setInput(const QString &rectsJson) {
  auto *w = m_window->windowHandle();
  if (!w) return;
  QRegion r;
  for (const auto &v : QJsonDocument::fromJson(rectsJson.toUtf8()).array()) {
    const auto o = v.toObject();
    r += QRect(qFloor(o["x"].toDouble()), qFloor(o["y"].toDouble()), qCeil(o["w"].toDouble()), qCeil(o["h"].toDouble()));
  }
  w->setMask(r);
}

void Bridge::setLock(bool on) {
  auto *w = m_window->windowHandle();
  if (!w) return;
  if (auto *ls = LayerShellQt::Window::get(w)) {
    ls->setLayer(on ? LayerShellQt::Window::LayerOverlay : LayerShellQt::Window::LayerTop);
    ls->setKeyboardInteractivity(on ? LayerShellQt::Window::KeyboardInteractivityExclusive
                                    : LayerShellQt::Window::KeyboardInteractivityOnDemand);
  }
  if (on) w->setMask(QRegion());  // the whole surface takes input while locked
  m_window->activateWindow();
}

void Bridge::setExclusive(int px) {
  if (auto *w = m_window->windowHandle())
    if (auto *ls = LayerShellQt::Window::get(w)) ls->setExclusiveZone(px);
}
