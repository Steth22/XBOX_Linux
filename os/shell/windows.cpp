#include "windows.h"
#include <KWayland/Client/connection_thread.h>
#include <KWayland/Client/plasmawindowmanagement.h>
#include <KWayland/Client/registry.h>
#include <QBuffer>
#include <QIcon>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QTimer>

using namespace KWayland::Client;

WindowTracker::WindowTracker(QObject *parent) : QObject(parent) {
  auto *conn = ConnectionThread::fromApplication(this);
  if (!conn) return;
  auto *reg = new Registry(this);
  reg->create(conn);
  connect(reg, &Registry::plasmaWindowManagementAnnounced, this, [this, reg](quint32 name, quint32 version) {
    m_pwm = reg->createPlasmaWindowManagement(name, version, this);
    connect(m_pwm, &PlasmaWindowManagement::windowCreated, this, &WindowTracker::add);
    connect(m_pwm, &PlasmaWindowManagement::activeWindowChanged, this, &WindowTracker::changed);
    for (auto *w : m_pwm->windows()) add(w);
  });
  reg->setup();
}

void WindowTracker::add(PlasmaWindow *w) {
  for (auto sig : {&PlasmaWindow::titleChanged, &PlasmaWindow::appIdChanged, &PlasmaWindow::activeChanged,
                   &PlasmaWindow::minimizedChanged, &PlasmaWindow::maximizedChanged, &PlasmaWindow::fullscreenChanged,
                   &PlasmaWindow::minimizeableChanged, &PlasmaWindow::maximizeableChanged, &PlasmaWindow::fullscreenableChanged,
                   &PlasmaWindow::iconChanged, &PlasmaWindow::skipTaskbarChanged})
    connect(w, sig, this, &WindowTracker::changed);
  connect(w, &PlasmaWindow::unmapped, this, [this] { QTimer::singleShot(0, this, &WindowTracker::changed); });
  connect(w, &QObject::destroyed, this, &WindowTracker::changed);
  // Wayland does not let a window take focus by itself. When Console Mode comes back
  // (after PC Mode or after a game exits), the desktop hands it the keyboard.
  auto focusConsole = [w] {
    if (w->appId() != "uraxos-shell") return;
    for (int ms : {150, 500, 1000, 2000, 3500})
      QTimer::singleShot(ms, w, [w] { if (!w->isActive()) w->requestActivate(); });
  };
  connect(w, &PlasmaWindow::appIdChanged, w, focusConsole);
  focusConsole();
  emit changed();
}

static bool isDesktopSurface(const QString &appId) {
  return appId == "uraxos-shell" || appId == "uraxos-desktop" || appId == "uraxos-greeter"
      || appId == "urax-shell" || appId == "org.kde.plasmashell";
}

QString WindowTracker::json() const {
  QJsonArray list;
  if (!m_pwm) return "[]";
  for (auto *w : m_pwm->windows()) {
    if (!w->isValid() || w->skipTaskbar() || isDesktopSurface(w->appId())) continue;
    QString icon = m_iconCache.value(w->appId());
    if (icon.isEmpty() && !w->icon().isNull()) {
      QByteArray png;
      QBuffer buf(&png);
      buf.open(QIODevice::WriteOnly);
      w->icon().pixmap(64, 64).save(&buf, "PNG");
      icon = "data:image/png;base64," + QString::fromLatin1(png.toBase64());
      m_iconCache.insert(w->appId(), icon);
    }
    list.append(QJsonObject{{"id", QString::fromLatin1(w->uuid())}, {"title", w->title()}, {"app", w->appId()},
                            {"active", w->isActive()}, {"min", w->isMinimized()}, {"max", w->isMaximized()},
                            {"full", w->isFullscreen()}, {"canMin", w->isMinimizeable()},
                            {"canMax", w->isMaximizeable()}, {"canFull", w->isFullscreenable()}, {"icon", icon}});
  }
  return QString::fromUtf8(QJsonDocument(list).toJson(QJsonDocument::Compact));
}

PlasmaWindow *WindowTracker::find(const QString &id) const {
  if (!m_pwm) return nullptr;
  for (auto *w : m_pwm->windows())
    if (w->isValid() && !isDesktopSurface(w->appId()) && QString::fromLatin1(w->uuid()) == id) return w;
  return nullptr;
}

void WindowTracker::activate(const QString &id) {
  if (auto *w = find(id)) w->requestActivate();
}
void WindowTracker::toggle(const QString &id) {
  auto *w = find(id);
  if (!w) return;
  if (w->isActive() && !w->isMinimized() && w->isMinimizeable()) w->requestToggleMinimized();
  else w->requestActivate();
}
void WindowTracker::minimize(const QString &id) {
  if (auto *w = find(id); w && w->isMinimizeable() && !w->isMinimized()) w->requestToggleMinimized();
}
void WindowTracker::maximize(const QString &id) {
  if (auto *w = find(id); w && w->isMaximizeable()) {
    if (w->isMinimized()) w->requestActivate();
    w->requestToggleMaximized();
  }
}
void WindowTracker::fullscreen(const QString &id) {
  if (auto *w = find(id); w && w->isFullscreenable()) {
    if (!w->isActive()) w->requestActivate();
    w->requestToggleFullscreen();
  }
}
bool WindowTracker::toggleActiveFullscreen() {
  auto *w = m_pwm ? m_pwm->activeWindow() : nullptr;
  if (!w || !w->isValid() || isDesktopSurface(w->appId()) || !w->isFullscreenable()) return false;
  w->requestToggleFullscreen();
  return true;
}
void WindowTracker::close(const QString &id) {
  if (auto *w = find(id)) w->requestClose();
}
void WindowTracker::showDesktop(bool on) {
  if (m_pwm) m_pwm->setShowingDesktop(on);
}

int WindowTracker::appWindows() const {
  int n = 0;
  if (!m_pwm) return 0;
  for (auto *w : m_pwm->windows())
    if (w->isValid() && !w->skipTaskbar() && !isDesktopSurface(w->appId())
        && !w->appId().startsWith("uraxos") && !w->appId().startsWith("urax-shell")) ++n;
  return n;
}

bool WindowTracker::hasVisible(const QString &appId) const {
  if (!m_pwm) return false;
  for (auto *w : m_pwm->windows())
    if (w->isValid() && w->appId() == appId && !w->isMinimized()) return true;
  return false;
}
bool WindowTracker::hasActiveFullscreen() const {
  if (!m_pwm) return false;
  auto *w = m_pwm->activeWindow();
  return w && w->isValid() && !isDesktopSurface(w->appId()) && w->isFullscreen() && !w->isMinimized();
}
