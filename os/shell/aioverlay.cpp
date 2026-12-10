// urax-shell --ai-overlay: the "AI is Running Right Now" frame (owner decision 2026-12-10).
// Started by urax-ai (as the signed-in profile) while an AI tool controls the device, stopped
// when it goes idle or the owner presses Options / Esc. A layer-shell surface above everything,
// games included, that takes no input (clicks go through to what is under it).
//
// The AI must not see it: urax-ai asks this process for its screenshots ("shot <path>" on
// $XDG_RUNTIME_DIR/urax-ai-overlay.sock). It hides itself, grabs the screen from KWin, shows
// itself again and writes the picture.
#include "aioverlay.h"
#include "bridge.h"
#include <LayerShellQt/Window>
#include <QApplication>
#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QLocalServer>
#include <QLocalSocket>
#include <QPainter>
#include <QPainterPath>
#include <QScreen>
#include <QTimer>
#include <QWidget>
#include <QWindow>

namespace {

const QColor ORANGE(255, 136, 20);

class Overlay : public QWidget {
public:
  Overlay() {
    setAttribute(Qt::WA_TranslucentBackground);
    setAttribute(Qt::WA_ShowWithoutActivating);
    setWindowFlags(Qt::FramelessWindowHint | Qt::WindowTransparentForInput | Qt::WindowDoesNotAcceptFocus);
  }

protected:
  void paintEvent(QPaintEvent *) override {
    QPainter p(this);
    p.setRenderHint(QPainter::Antialiasing);
    const int W = width(), H = height(), E = 64;
    // Orange light along the four edges, fading inwards.
    auto edge = [&](QPointF a, QPointF b, QRectF r) {
      QLinearGradient g(a, b);
      QColor c = ORANGE;
      c.setAlpha(210);
      g.setColorAt(0, c);
      c.setAlpha(70);
      g.setColorAt(0.35, c);
      c.setAlpha(0);
      g.setColorAt(1, c);
      p.fillRect(r, g);
    };
    edge({0, 0}, {0, double(E)}, QRectF(0, 0, W, E));
    edge({0, double(H)}, {0, double(H - E)}, QRectF(0, H - E, W, E));
    edge({0, 0}, {double(E), 0}, QRectF(0, 0, E, H));
    edge({double(W), 0}, {double(W - E), 0}, QRectF(W - E, 0, E, H));

    // The message, top centre: title, then "Press [Options] or [Esc] to Stop Them".
    QFont title = font();
    title.setPixelSize(34);
    title.setWeight(QFont::Bold);
    QFont line = font();
    line.setPixelSize(23);
    const QString t = "AI is Running Right Now";
    const QString a = "Press ", b = " or ", c = " to Stop Them";
    const QFontMetrics ft(title), fl(line);
    const int optW = 54, escW = 62, keyH = 32, gap = 8;
    const int lineW = fl.horizontalAdvance(a) + optW + fl.horizontalAdvance(b) + escW + fl.horizontalAdvance(c) + 2 * gap;
    const int boxW = qMax(ft.horizontalAdvance(t), lineW) + 64, boxH = 122;
    const QRectF box((W - boxW) / 2.0, 34, boxW, boxH);
    QPainterPath bg;
    bg.addRoundedRect(box, 6, 6);
    p.fillPath(bg, QColor(12, 10, 8, 215));
    p.setPen(QPen(ORANGE, 2));
    p.drawPath(bg);

    p.setFont(title);
    p.setPen(Qt::white);
    p.drawText(QRectF(box.x(), box.y() + 14, box.width(), 44), Qt::AlignHCenter | Qt::AlignVCenter, t);

    p.setFont(line);
    const QColor soft(235, 235, 235);
    double x = box.x() + (box.width() - lineW) / 2.0;
    const double y = box.y() + 72, mid = y + keyH / 2.0;
    auto text = [&](const QString &s) {
      p.setPen(soft);
      p.drawText(QRectF(x, y, fl.horizontalAdvance(s) + 2, keyH), Qt::AlignVCenter, s);
      x += fl.horizontalAdvance(s);
    };
    text(a);
    x += gap / 2.0;
    // Options button: a pill with three lines (the controller's OPTIONS button).
    p.setPen(QPen(Qt::white, 2));
    p.setBrush(Qt::NoBrush);
    p.drawRoundedRect(QRectF(x, mid - 14, optW, 28), 14, 14);
    for (int i = -1; i <= 1; ++i) p.drawLine(QPointF(x + 17, mid + i * 6), QPointF(x + optW - 17, mid + i * 6));
    x += optW + gap / 2.0;
    text(b);
    x += gap / 2.0;
    // Esc key: a keycap.
    p.setPen(QPen(Qt::white, 2));
    p.drawRoundedRect(QRectF(x, mid - keyH / 2.0, escW, keyH), 5, 5);
    QFont k = line;
    k.setPixelSize(18);
    k.setWeight(QFont::DemiBold);
    p.setFont(k);
    p.setPen(Qt::white);
    p.drawText(QRectF(x, mid - keyH / 2.0, escW, keyH), Qt::AlignCenter, "Esc");
    p.setFont(line);
    x += escW + gap / 2.0;
    text(c);
  }
};

void place(Overlay *w) {
  w->winId();
  if (auto *ls = LayerShellQt::Window::get(w->windowHandle())) {
    ls->setLayer(LayerShellQt::Window::LayerOverlay);
    ls->setAnchors({LayerShellQt::Window::AnchorTop, LayerShellQt::Window::AnchorBottom,
                    LayerShellQt::Window::AnchorLeft, LayerShellQt::Window::AnchorRight});
    ls->setExclusiveZone(-1);
    ls->setKeyboardInteractivity(LayerShellQt::Window::KeyboardInteractivityNone);
    ls->setScope("urax-ai-overlay");
  }
}

}  // namespace

int runAiOverlay(QApplication &app) {
  app.setDesktopFileName("uraxos-shell");  // the same KWin screenshot permission as the shell
  auto *w = new Overlay;
  if (QScreen *s = app.primaryScreen()) w->resize(s->size());
  place(w);
  w->show();

  const QString dir = qEnvironmentVariable("XDG_RUNTIME_DIR", "/tmp");
  const QString sock = dir + "/urax-ai-overlay.sock";
  QLocalServer::removeServer(sock);
  auto *server = new QLocalServer(&app);
  server->setSocketOptions(QLocalServer::UserAccessOption);  // the profile (and root, urax-ai) only
  if (!server->listen(sock)) return 1;
  QObject::connect(server, &QLocalServer::newConnection, [server, w, dir] {
    QLocalSocket *c = server->nextPendingConnection();
    QObject::connect(c, &QLocalSocket::disconnected, c, &QObject::deleteLater);
    QObject::connect(c, &QLocalSocket::readyRead, c, [c, w, dir] {
      if (!c->canReadLine()) return;
      const QString line = QString::fromUtf8(c->readLine()).trimmed();
      if (!line.startsWith("shot ")) { c->write("err\n"); c->flush(); return; }
      const QString path = line.mid(5);
      // Only a file in this profile's runtime folder.
      if (QFileInfo(path).absolutePath() != QDir(dir).absolutePath() || !path.endsWith(".jpg")) {
        c->write("err\n");
        c->flush();
        return;
      }
      w->hide();
      // Two frames for KWin to drop the surface, then the screen as the AI should see it.
      QTimer::singleShot(90, c, [c, w, path] {
        const QImage img = grabScreen();
        place(static_cast<Overlay *>(w));
        w->show();
        const bool ok = !img.isNull() && img.save(path, "JPG", 85);
        c->write(ok ? "ok\n" : "err\n");
        c->flush();
      });
    });
  });
  return app.exec();
}
