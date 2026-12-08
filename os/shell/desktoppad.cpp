#include "desktoppad.h"
#include "windows.h"

#include <QDBusConnection>
#include <QDBusMessage>
#include <QDBusObjectPath>
#include <QDBusPendingCallWatcher>
#include <QDBusPendingReply>
#include <QDir>
#include <QFile>
#include <QJsonDocument>
#include <QJsonObject>
#include <QStandardPaths>
#include <QUuid>
#include <algorithm>
#include <cerrno>
#include <cmath>
#include <fcntl.h>
#include <sys/ioctl.h>
#include <unistd.h>

namespace {
const QString service = "org.freedesktop.portal.Desktop";
const QString desktopPath = "/org/freedesktop/portal/desktop";
const QString remote = "org.freedesktop.portal.RemoteDesktop";
const QString requestInterface = "org.freedesktop.portal.Request";
const QString sessionInterface = "org.freedesktop.portal.Session";
constexpr unsigned keyboardAndPointer = 3;
constexpr int stickAxes[] = {ABS_X, ABS_Y, ABS_RX, ABS_RY, ABS_HAT0X, ABS_HAT0Y};
}

DesktopPad::DesktopPad(WindowTracker *tracker, QObject *parent) : QObject(parent), m_tracker(tracker) {
  m_poll.setInterval(16);
  connect(&m_poll, &QTimer::timeout, this, &DesktopPad::poll);
}

DesktopPad::~DesktopPad() { cancel("off"); }

void DesktopPad::readSpeed() {
  QFile f(QStandardPaths::writableLocation(QStandardPaths::GenericConfigLocation) + "/uraxos/prefs.json");
  if (!f.open(QIODevice::ReadOnly)) return;
  const QJsonValue v = QJsonDocument::fromJson(f.readAll()).object().value("sens");
  if (!v.isDouble()) return;
  // 50 (the default) keeps the old speed; 0 is half of it, 100 one and a half times.
  m_speed = 20 * (0.5 + std::clamp(v.toDouble(), 0.0, 100.0) / 100);
}

void DesktopPad::setStatus(const QString &status) {
  if (m_status == status) return;
  m_status = status;
  emit statusChanged(status);
}

void DesktopPad::setEnabled(bool enabled) {
  if (!enabled) {
    cancel("off");
  } else if (m_session.isEmpty() && m_request.isEmpty()) {
    setStatus("permission");
    request(Stage::Create);
  }
}

void DesktopPad::request(Stage stage) {
  m_stage = stage;
  auto bus = QDBusConnection::sessionBus();
  const auto token = "urax_" + QUuid::createUuid().toString(QUuid::Id128);
  const auto sender = bus.baseService().mid(1).replace('.', '_');
  m_request = desktopPath + "/request/" + sender + '/' + token;
  if (!bus.connect(service, m_request, requestInterface, "Response", this, SLOT(portalResponse(uint,QVariantMap)))) {
    cancel("unavailable");
    return;
  }
  QVariantMap options{{"handle_token", token}};
  QVariantList args;
  QString method;
  if (stage == Stage::Create) {
    method = "CreateSession";
    options["session_handle_token"] = "session_" + token;
  } else {
    args << QVariant::fromValue(QDBusObjectPath(m_session));
    if (stage == Stage::Devices) {
      method = "SelectDevices";
      options["types"] = keyboardAndPointer;
    } else {
      method = "Start";
      args << QString();
    }
  }
  args << options;
  auto message = QDBusMessage::createMethodCall(service, desktopPath, remote, method);
  message.setArguments(args);
  auto *pending = new QDBusPendingCallWatcher(bus.asyncCall(message), this);
  connect(pending, &QDBusPendingCallWatcher::finished, this, [this, expected = m_request](QDBusPendingCallWatcher *watcher) {
    const QDBusPendingReply<QDBusObjectPath> reply = *watcher;
    watcher->deleteLater();
    if (m_request == expected && (reply.isError() || reply.value().path() != expected)) cancel("unavailable");
  });
}

void DesktopPad::portalResponse(uint response, const QVariantMap &details) {
  if (m_request.isEmpty()) return;
  auto bus = QDBusConnection::sessionBus();
  bus.disconnect(service, m_request, requestInterface, "Response", this, SLOT(portalResponse(uint,QVariantMap)));
  m_request.clear();
  if (response) {
    cancel("declined");
    return;
  }
  if (m_stage == Stage::Create) {
    // The session handle is a string with early portal versions.
    const auto handle = details.value("session_handle");
    m_session = handle.canConvert<QDBusObjectPath>() ? handle.value<QDBusObjectPath>().path() : handle.toString();
    if (!m_session.startsWith(desktopPath + "/session/") ||
        !bus.connect(service, m_session, sessionInterface, "Closed", this, SLOT(portalClosed()))) {
      cancel("unavailable");
      return;
    }
    request(Stage::Devices);
  } else if (m_stage == Stage::Devices) {
    request(Stage::Start);
  } else if ((details.value("devices").toUInt() & keyboardAndPointer) == keyboardAndPointer) {
    m_scanDelay = 0;
    setStatus("waiting");
    m_poll.start();
  } else {
    cancel("declined");
  }
}

void DesktopPad::portalClosed() { cancel("off"); }

void DesktopPad::cancel(const QString &status) {
  m_poll.stop();
  closePad();
  auto bus = QDBusConnection::sessionBus();
  if (!m_request.isEmpty()) {
    bus.disconnect(service, m_request, requestInterface, "Response", this, SLOT(portalResponse(uint,QVariantMap)));
    bus.call(QDBusMessage::createMethodCall(service, m_request, requestInterface, "Close"), QDBus::NoBlock);
    m_request.clear();
  }
  if (!m_session.isEmpty()) {
    bus.disconnect(service, m_session, sessionInterface, "Closed", this, SLOT(portalClosed()));
    bus.call(QDBusMessage::createMethodCall(service, m_session, sessionInterface, "Close"), QDBus::NoBlock);
    m_session.clear();
  }
  setStatus(status);
}

void DesktopPad::notify(const QString &method, const QVariantList &args, const QVariantMap &options) {
  if (m_session.isEmpty()) return;
  auto message = QDBusMessage::createMethodCall(service, desktopPath, remote, method);
  QVariantList arguments{QVariant::fromValue(QDBusObjectPath(m_session)), options};
  arguments.append(args);
  message.setArguments(arguments);
  QDBusConnection::sessionBus().call(message, QDBus::NoBlock);
}

void DesktopPad::key(int code, bool down) {
  if (m_keys.contains(code) == down) return;
  if (down) m_keys.insert(code); else m_keys.remove(code);
  notify("NotifyKeyboardKeycode", {code, uint(down)});
}

void DesktopPad::shortcut(int modifier, int code) {
  if (modifier) key(modifier, true);
  key(code, true);
  key(code, false);
  if (modifier) key(modifier, false);
}

void DesktopPad::button(int code, bool down) {
  if (m_buttons.contains(code) == down) return;
  if (down) m_buttons.insert(code); else m_buttons.remove(code);
  notify("NotifyPointerButton", {code, uint(down)});
}

void DesktopPad::releaseInput() {
  const auto keys = m_keys;
  const auto buttons = m_buttons;
  for (int code : keys) key(code, false);
  for (int code : buttons) button(code, false);
  finishScroll();
}

void DesktopPad::finishScroll() {
  if (!m_scrolling) return;
  notify("NotifyPointerAxis", {0.0, 0.0}, {{"finish", true}});
  m_scrolling = false;
}

void DesktopPad::openPad() {
  const QDir input("/dev/input");
  for (const auto &name : input.entryList({"event*"}, QDir::System | QDir::Files)) {
    const int fd = open(QFile::encodeName(input.filePath(name)).constData(), O_RDONLY | O_NONBLOCK | O_CLOEXEC);
    if (fd < 0) continue;
    std::array<unsigned char, (KEY_MAX + 8) / 8> keys{};
    std::array<input_absinfo, ABS_CNT> axes{};
    if (ioctl(fd, EVIOCGBIT(EV_KEY, keys.size()), keys.data()) <= 0 ||
        !(keys[BTN_SOUTH / 8] & (1 << (BTN_SOUTH % 8))) ||
        ioctl(fd, EVIOCGABS(ABS_X), &axes[ABS_X]) < 0 ||
        ioctl(fd, EVIOCGABS(ABS_Y), &axes[ABS_Y]) < 0) {
      close(fd);
      continue;
    }
    for (const int code : stickAxes) ioctl(fd, EVIOCGABS(code), &axes[code]);
    m_axes = axes;
    m_fd = fd;
    m_modifier = false;
    setStatus("on");
    return;
  }
  setStatus("waiting");
}

void DesktopPad::closePad() {
  releaseInput();
  if (m_fd >= 0) close(m_fd);
  m_fd = -1;
  m_modifier = false;
}

double DesktopPad::axis(int code) const {
  const auto &a = m_axes[code];
  const double half = (double(a.maximum) - a.minimum) * 0.5;
  if (half <= 0) return 0;
  const double value = std::clamp((double(a.value) - a.minimum - half) / half, -1.0, 1.0);
  constexpr double deadzone = 0.17;
  return std::copysign(std::max(0.0, (std::abs(value) - deadzone) / (1 - deadzone)), value);
}

void DesktopPad::process(const input_event &e, bool console, bool fullscreen) {
  if (e.type == EV_ABS && e.code < m_axes.size()) {
    m_axes[e.code].value = e.value;
    if (console || fullscreen) return;
    if (e.code == ABS_HAT0X) { key(KEY_LEFT, e.value < 0); key(KEY_RIGHT, e.value > 0); }
    if (e.code == ABS_HAT0Y) { key(KEY_UP, e.value < 0); key(KEY_DOWN, e.value > 0); }
    return;
  }
  if (e.type != EV_KEY || e.value == 2 || console) return;
  const bool down = e.value == 1;
  if (e.code == BTN_TL) { m_modifier = down; return; }
  if (m_modifier && down) {
    if (e.code == BTN_NORTH && !m_tracker->toggleActiveFullscreen()) shortcut(0, KEY_F11);
    if (fullscreen) return;
    if (e.code == BTN_SOUTH) shortcut(KEY_LEFTCTRL, KEY_C);
    else if (e.code == BTN_WEST) shortcut(KEY_LEFTCTRL, KEY_V);
    else if (e.code == BTN_EAST) shortcut(KEY_LEFTALT, KEY_F4);
    else if (e.code == BTN_START) shortcut(KEY_LEFTALT, KEY_TAB);
    return;
  }
  if (fullscreen) return;
  switch (e.code) {
  case BTN_SOUTH: button(BTN_LEFT, down); break;
  case BTN_WEST: button(BTN_RIGHT, down); break;
  case BTN_EAST: key(KEY_ESC, down); break;
  case BTN_NORTH: key(KEY_ENTER, down); break;
  case BTN_TR: key(KEY_TAB, down); break;
  case BTN_START: if (down) emit startMenuRequested(); break;
  case BTN_DPAD_LEFT: key(KEY_LEFT, down); break;
  case BTN_DPAD_RIGHT: key(KEY_RIGHT, down); break;
  case BTN_DPAD_UP: key(KEY_UP, down); break;
  case BTN_DPAD_DOWN: key(KEY_DOWN, down); break;
  }
}

void DesktopPad::poll() {
  if (m_fd < 0) {
    if (m_scanDelay-- > 0) return;
    m_scanDelay = 60;
    openPad();
    if (m_fd < 0) return;
  }
  const bool console = m_tracker->hasVisible("uraxos-shell");
  const bool fullscreen = m_tracker->hasActiveFullscreen();
  if (console || fullscreen) releaseInput();
  if (console) m_modifier = false;
  input_event events[64];
  const auto count = read(m_fd, events, sizeof(events));
  if (count == 0 || (count < 0 && errno != EAGAIN && errno != EINTR)) {
    closePad();
    setStatus("waiting");
    return;
  }
  for (int i = 0; i < count / int(sizeof(input_event)); ++i) process(events[i], console, fullscreen);
  if (console || fullscreen) return;
  const double x = axis(ABS_X), y = axis(ABS_Y);
  if (--m_prefTick <= 0) { m_prefTick = 180; readSpeed(); }
  if (x || y) notify("NotifyPointerMotion", {x * std::abs(x) * m_speed, y * std::abs(y) * m_speed});
  const double dx = axis(ABS_RX), dy = axis(ABS_RY);
  if (dx || dy) {
    notify("NotifyPointerAxis", {dx * 8, dy * 8});
    m_scrolling = true;
  } else finishScroll();
}
