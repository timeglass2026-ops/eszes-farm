// Tesztszerver: a docs mappát szolgálja ki, a firebase-config.js helyett az emulátoros beállítást adja.
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../docs');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  if (p === '/firebase-config.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(`export const firebaseConfig = { apiKey: 'demo-key', projectId: '${process.argv[3] || 'demo-eszes'}', appId: '1:1:web:1' };`); }
  const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(Number(process.argv[2] || 3200), () => console.log('ok'));
