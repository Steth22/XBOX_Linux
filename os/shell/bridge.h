// Bridge between the UraxOS web UI and the real Linux system (power, audio, network,
// Bluetooth, apps, screenshots). Exposed to JavaScript through QWebChannel as "sys".
#pragma once
#include <QObject>
#include <QString>
#include <QJsonObject>
#include <QImage>
#include <functional>

class QWidget;
class WindowTracker;
class DesktopPad;

// The screen as it is now (the game in front), straight from KWin's ScreenShot2 (~50 ms; spectacle
// takes ~3 s on a PS4). Null when not possible. Shared by the Quick Menu snapshot and screenshots.
QImage grabScreen();

class Bridge : public QObject {
  Q_OBJECT
public:
  explicit Bridge(QWidget *window, QObject *parent = nullptr);
  void setTracker(WindowTracker *t);
  void setDesktopPad(DesktopPad *pad);
  static QJsonObject systemInfo();

public slots:
  void quit();                                  // power off the machine
  void reboot();
  void pcMode();                                // hide the shell, reveal the desktop (PC Mode)
  void launch(const QString &command);          // start an app; the shell returns when it exits
  void setVolume(int percent);
  int volume();
  void setWifi(bool on);
  void setBt(bool on);
  QString net();                                // JSON: wired/wifi state and visible networks (blocking; kept for old pages)
  QString wifiConnect(const QString &ssid, const QString &password);  // kept for old pages
  // Non-blocking calls; the answer arrives as reply(id, text). The page must never wait on
  // a slow command (a Wi-Fi scan, a connect) with the whole interface frozen.
  //   net [rescan]   wifi <ssid> <password>   shot   vol
  void call(int id, const QString &op, const QString &a, const QString &b);
  QString apps();                               // JSON: installed apps and Steam games
  QString screenshot();                         // returns the saved file path ("" on failure)
  QString pictures();                           // JSON list of screenshots
  // PC Mode (desktop surfaces)
  void spawn(const QString &command);           // start an app detached (PC Mode)
  void consoleMode();                           // bring Console Mode to the front
  void hideSelf();                              // hide this surface (the Quick Menu over a game)
  QString windows();                            // JSON list of real app windows
  void winToggle(const QString &id);
  void winActivate(const QString &id);
  void winMinimize(const QString &id);
  void winMaximize(const QString &id);
  void winFullscreen(const QString &id);
  void winClose(const QString &id);
  QString controllerStatus() const;
  void setController(bool enabled);
  void showDesktop(bool on);
  void setInput(const QString &rectsJson);      // clickable areas of this surface (CSS px)
  void setExclusive(int px);                    // space reserved at the bottom (taskbar)
  void setLock(bool on);                        // taskbar surface covers the screen above everything, keeps the keyboard
  // Generic, non-blocking call into a UraxOS service (/usr/libexec/urax/svc/<name>).
  // New features live in those services so this class stops growing; the answer
  // arrives as svcReply(id, json).
  void svc(int id, const QString &name, const QString &json);

signals:
  void altF4();
  void windowsChanged();
  void controllerChanged(const QString &status);
  void svcReply(int id, const QString &json);
  void reply(int id, const QString &text);
  void launchFailed(const QString &why);

private:
  QWidget *m_window;
  WindowTracker *m_tracker = nullptr;
  DesktopPad *m_desktopPad = nullptr;
  QString run(const QString &program, const QStringList &args, int timeoutMs = 8000);
  // Run a program without blocking; done(exitCode, stdout, stderr, timedOut).
  void runAsync(const QString &program, const QStringList &args, int timeoutMs,
                std::function<void(int, const QString &, const QString &, bool)> done, const QByteArray &input = {});
  void netAsync(int id, bool rescan);
  void backToConsole();
};
