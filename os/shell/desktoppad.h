#pragma once

#include <QObject>
#include <QSet>
#include <QTimer>
#include <QVariantMap>
#include <array>
#include <linux/input.h>

class WindowTracker;

class DesktopPad : public QObject {
  Q_OBJECT
public:
  explicit DesktopPad(WindowTracker *tracker, QObject *parent = nullptr);
  ~DesktopPad() override;
  QString status() const { return m_status; }
  void setEnabled(bool enabled);

signals:
  void statusChanged(const QString &status);
  void startMenuRequested();

private slots:
  void portalResponse(uint response, const QVariantMap &details);
  void portalClosed();

private:
  enum class Stage { Create, Devices, Start };
  void request(Stage stage);
  void cancel(const QString &status);
  void setStatus(const QString &status);
  void notify(const QString &method, const QVariantList &args, const QVariantMap &options = {});
  void poll();
  void openPad();
  void closePad();
  void releaseInput();
  void finishScroll();
  void process(const input_event &event, bool console, bool fullscreen);
  void key(int code, bool down);
  void shortcut(int modifier, int code);
  void button(int code, bool down);
  double axis(int code) const;

  WindowTracker *m_tracker;
  QTimer m_poll;
  QString m_status = "off";
  QString m_session;
  QString m_request;
  Stage m_stage = Stage::Create;
  int m_fd = -1;
  int m_scanDelay = 0;
  std::array<input_absinfo, ABS_CNT> m_axes{};
  QSet<int> m_keys;
  QSet<int> m_buttons;
  bool m_modifier = false;
  bool m_scrolling = false;
  // Settings > Devices > Stick sensitivity (0-100, prefs.json "sens"), read every few seconds.
  double m_speed = 20;
  int m_prefTick = 0;
  void readSpeed();
};
