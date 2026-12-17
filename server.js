const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000, MAX = 6, TTL = 24 * 3600e3, MAX_ITEMS = 400;
const PUB = path.join(__dirname, 'public');
const COLORS = ['#ff6b6b', '#ffd166', '#6bf0c0', '#74b9ff', '#e29bff', '#ff9f5a'];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
const rooms = new Map(), L = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => { let c; do c = Array.from({ length: 5 }, () => L[Math.random() * L.length | 0]).join(''); while (rooms.has(c)); return c; };
const json = (res, o, s = 200) => { res.writeHead(s, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(o)); };

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/create') { const c = newCode(); rooms.set(c, { items: new Map(), clients: new Map(), t: Date.now() }); return json(res, { code: c }); }
  if (u.pathname === '/api/room') {
    const r = rooms.get((u.searchParams.get('code') || '').toUpperCase());
    return json(res, r ? { ok: true, full: r.clients.size >= MAX } : { ok: false }, r ? 200 : 404);
  }
  let f = path.normalize(path.join(PUB, u.pathname === '/' ? 'index.html' : u.pathname));
  if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(PUB, 'index.html');
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

const wss = new WebSocketServer({ server });
const send = (ws, o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
const players = r => [...r.clients].map(([id, c]) => ({ id, name: c.name, color: c.color }));
const bcast = (r, o, except) => r.clients.forEach((c, id) => id !== except && send(c.ws, o));
const clean = (s, n) => String(s || '').replace(/[<>&"]/g, '').trim().slice(0, n);

wss.on('connection', ws => {
  let room = null, me = null; ws.alive = true;
  ws.on('pong', () => ws.alive = true);
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'join') {
      const r = rooms.get(clean(m.room, 5).toUpperCase());
      const id = clean(m.id, 24), name = clean(m.name, 14) || 'Guest';
      if (!r || !id) return send(ws, { t: 'error', code: 'NO_ROOM' });
      const old = r.clients.get(id);
      if (!old && r.clients.size >= MAX) return send(ws, { t: 'error', code: 'FULL' });
      if (old) { old.ws.removeAllListeners('close'); old.ws.close(); }
      const color = old ? old.color : COLORS.find(c => ![...r.clients.values()].some(x => x.color === c)) || COLORS[0];
      r.clients.set(id, { ws, name, color }); room = r; me = id;
      send(ws, { t: 'init', id, color, items: [...r.items.values()], players: players(r) });
      bcast(r, { t: 'players', players: players(r) });
      return;
    }
    if (!room) return;
    if (m.t === 'add' && room.items.size < MAX_ITEMS && m.item && m.item.id) {
      const it = { id: clean(m.item.id, 24), k: clean(m.item.k, 12), c: clean(m.item.c, 9), x: +m.item.x || 0, y: +m.item.y || 0, by: me };
      room.items.set(it.id, it); bcast(room, { t: 'add', item: it }, me);
    } else if (m.t === 'move' && room.items.has(m.id)) {
      const it = room.items.get(m.id); it.x = +m.x || 0; it.y = +m.y || 0; bcast(room, { t: 'move', id: m.id, x: it.x, y: it.y }, me);
    } else if (m.t === 'remove' && room.items.delete(m.id)) bcast(room, { t: 'remove', id: m.id }, me);
    else if (m.t === 'cur') bcast(room, { t: 'cur', id: me, x: +m.x || 0, y: +m.y || 0 }, me);
  });
  ws.on('close', () => {
    if (!room) return;
    const c = room.clients.get(me);
    if (c && c.ws === ws) { room.clients.delete(me); bcast(room, { t: 'players', players: players(room) }); }
  });
});

setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 30000);
setInterval(() => rooms.forEach((r, c) => {
  if (Date.now() - r.t > TTL) { r.clients.forEach(x => { send(x.ws, { t: 'error', code: 'EXPIRED' }); x.ws.close(); }); rooms.delete(c); }
}), 600000);
server.listen(PORT, () => console.log('Listening on :' + PORT));
