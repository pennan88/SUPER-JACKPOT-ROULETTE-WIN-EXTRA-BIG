// Local dev only (not deployed): `node scripts/dev-server.js` then open http://localhost:5173
const http = require('http');
const fs = require('fs');
const path = require('path');
// 👯 the room server too, so playing with friends works locally (two browsers, or a private window).
// No secret code unless you set one: SECRET_CODE=test node scripts/dev-server.js
const rooms = import('../server/rooms.mjs').then((m) => m.createRooms({ secret: process.env.SECRET_CODE, regulars: m.REGULARS }));

const root = path.join(__dirname, '..');
const port = process.env.PORT || 5173;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

http
  .createServer((req, res) => {
    if (req.url.startsWith('/rooms/')) return rooms.then((handle) => handle(req, res));
    let p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.normalize(path.join(root, p));
    if (!file.startsWith(root)) {
      res.writeHead(403);
      return res.end();
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404);
        return res.end('Not found');
      }
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  })
  .listen(port, () => console.log(`SUPER JACKPOT ROULETTE WIN EXTRA BIG → http://localhost:${port}`));
