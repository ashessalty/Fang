// Fang web panel: read-only dashboard over express + socket.io.
// Started automatically by main.js when present (PORT, default 3000).
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import qrcode from 'qrcode';

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Fang</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; font-family: ui-monospace, Consolas, monospace; background: #12081a; color: #e8e0f0; }
  main { max-width: 720px; margin: 0 auto; padding: 32px 20px; }
  h1 { color: #e05aff; margin: 0 0 4px; letter-spacing: 2px; }
  .sub { color: #7a6a8a; margin-bottom: 24px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; }
  .card { background: #1d1028; border: 1px solid #33203f; border-radius: 10px; padding: 14px 16px; }
  .card .k { color: #7a6a8a; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; }
  .card .v { font-size: 18px; margin-top: 4px; word-break: break-all; }
  .ok { color: #4be08a; } .warn { color: #ffc14d; }
  #qr { text-align: center; margin: 24px 0; }
  #qr img { width: 260px; height: 260px; background: #fff; padding: 10px; border-radius: 12px; }
  #qr.hidden { display: none; }
</style>
</head>
<body>
<main>
  <h1>FANG</h1>
  <div class="sub">WhatsApp AI agent - live panel</div>
  <div class="grid">
    <div class="card"><div class="k">Status</div><div class="v" id="status">connecting</div></div>
    <div class="card"><div class="k">Number</div><div class="v" id="number">-</div></div>
    <div class="card"><div class="k">Plugins</div><div class="v" id="plugins">-</div></div>
    <div class="card"><div class="k">Uptime</div><div class="v" id="uptime">-</div></div>
  </div>
  <div id="qr" class="hidden"><img id="qr-img" alt="QR code" /></div>
</main>
<script src="/socket.io/socket.io.js"></script>
<script>
  const socket = io();
  const $ = (id) => document.getElementById(id);
  socket.on('state', (s) => {
    $('status').textContent = s.connected ? 'connected' : 'connecting';
    $('status').className = 'v ' + (s.connected ? 'ok' : 'warn');
    $('number').textContent = s.number || '-';
    $('plugins').textContent = s.plugins;
    $('uptime').textContent = s.uptime;
    if (s.connected) $('qr').classList.add('hidden');
  });
  socket.on('qr', (dataUrl) => {
    $('qr-img').src = dataUrl;
    $('qr').classList.remove('hidden');
  });
</script>
</body>
</html>`;

function uptimeString() {
  const seconds = Math.floor(process.uptime());
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m ${seconds % 60}s`;
}

function snapshot(conn) {
  const live = conn || global.conn;
  return {
    connected: !!live?.user,
    number: live?.user?.id?.split('@')[0] || '',
    plugins: Object.keys(global.plugins || {}).length,
    uptime: uptimeString(),
  };
}

export default function startServer(conn, port = 3000) {
  const app = express();
  const http = createServer(app);
  const io = new Server(http);

  app.get('/', (_req, res) => res.type('html').send(PAGE));

  io.on('connection', (socket) => {
    socket.emit('state', snapshot(conn));
  });

  // main.js pushes pairing QR codes here.
  global.panelEmit = async (event, data) => {
    if (event === 'qr') {
      try {
        io.emit('qr', await qrcode.toDataURL(data, { margin: 1, width: 320 }));
      } catch {
        // Ignore render errors; the terminal still shows the QR.
      }
      return;
    }
    io.emit(event, data);
  };

  http.listen(port, () => {
    console.log(`[ PANEL ] Web panel: http://localhost:${port}`);
  });

  return { app, io, server: http };
}
