// clawpilot-managed
const http = require('http'), fs = require('fs'), path = require('path');
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const ROOT = path.resolve(__dirname, ['public', 'src/game', 'src', '.'].find(d => fs.existsSync(path.join(__dirname, d, 'index.html'))) || '.');
const nf = res => { res.writeHead(404); res.end(); };
http.createServer((req, res) => {
  let u;
  try { u = decodeURIComponent((req.url || '/').split('?')[0]); } catch { return nf(res); }
  if (u === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'ok', version: process.env.VERSION || 'dev' }));
  }
  const f = path.join(ROOT, path.normalize('/' + (u === '/' ? 'index.html' : u)));
  if (!f.startsWith(ROOT + path.sep)) return nf(res);
  fs.readFile(f, (e, b) => {
    if (e) return nf(res);
    res.writeHead(200, { 'Content-Type': T[path.extname(f).toLowerCase()] || 'application/octet-stream' }); res.end(b);
  });
}).listen(process.env.PORT || 8080);
