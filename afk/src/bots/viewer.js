'use strict';
/**
 * Botun gözünden canlı 3D görüntü (prismarine-viewer).
 * Worker process içinde çalışır; sadece 127.0.0.1'e bağlanır, dışarıya ana uygulama
 * /viewer/<botId>/ yolundan yetki kontrolüyle proxy'ler.
 */
const http = require('http');

const IDLE_MS = 3 * 60 * 1000;

function startViewer(bot, { port, prefix, viewDistance = 4, onIdle }) {
  return new Promise((resolve, reject) => {
    let express;
    let socketIo;
    let WorldView;
    let setupRoutes;
    try {
      express = require('express');
      socketIo = require('socket.io');
      // viewer/index.js tarayıcı tarafını da yükler ve Node'da 'canvas' ister; sunucuya sadece WorldView lazım
      ({ WorldView } = require('prismarine-viewer/viewer/lib/worldView'));
      ({ setupRoutes } = require('prismarine-viewer/lib/common'));
    } catch (e) {
      reject(new Error(`prismarine-viewer yüklenemedi: ${String(e.message).split('\n')[0]}`));
      return;
    }

    const app = express();
    const server = http.createServer(app);
    const io = socketIo(server, { path: prefix + '/socket.io', serveClient: false });
    setupRoutes(app, prefix);

    // Oyuncu skinleri (textures.minecraft.net CORS başlığı göndermiyor)
    app.get(prefix + '/texture/:hash([0-9a-f]+)', async (req, res) => {
      try {
        const r = await fetch(`https://textures.minecraft.net/texture/${req.params.hash}`, { signal: AbortSignal.timeout(8000) });
        if (!r.ok) return res.sendStatus(r.status === 404 ? 404 : 502);
        res.type('png').set('Cache-Control', 'public, max-age=86400').send(Buffer.from(await r.arrayBuffer()));
      } catch {
        res.sendStatus(502);
      }
    });

    const sockets = new Set();
    let idleTimer = null;
    let closed = false;
    const armIdle = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => { if (!sockets.size) close('idle'); }, IDLE_MS);
    };

    io.on('connection', (socket) => {
      if (!bot.entity) { socket.disconnect(true); return; }
      sockets.add(socket);
      clearTimeout(idleTimer);

      socket.emit('version', bot.version);
      const worldView = new WorldView(bot.world, viewDistance, bot.entity.position, socket);
      worldView.init(bot.entity.position);

      let last = '';
      const sendPosition = () => {
        const e = bot.entity;
        if (!e) return;
        const key = `${e.position.x.toFixed(2)},${e.position.y.toFixed(2)},${e.position.z.toFixed(2)},${e.yaw.toFixed(3)},${e.pitch.toFixed(3)}`;
        if (key === last) return;
        last = key;
        socket.emit('position', { pos: e.position, yaw: e.yaw, pitch: e.pitch, addMesh: true });
        worldView.updatePosition(e.position);
      };
      bot.on('move', sendPosition);
      // Sadece kafa dönünce 'move' gelmeyebilir; kısa aralıkla kontrol et
      const ticker = setInterval(sendPosition, 100);
      worldView.listenToBot(bot);
      sendPosition();

      socket.on('disconnect', () => {
        clearInterval(ticker);
        bot.removeListener('move', sendPosition);
        try { worldView.removeListenersFromBot(bot); } catch { /* ignore */ }
        sockets.delete(socket);
        if (!sockets.size) armIdle();
      });
    });

    function close(reason) {
      if (closed) return;
      closed = true;
      clearTimeout(idleTimer);
      for (const s of sockets) { try { s.disconnect(true); } catch { /* ignore */ } }
      try { io.close(); } catch { /* ignore */ }
      server.close();
      if (onIdle && reason === 'idle') onIdle();
    }

    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.removeListener('error', reject);
      armIdle();
      resolve({ port, close, clients: () => sockets.size });
    });
  });
}

module.exports = { startViewer };
