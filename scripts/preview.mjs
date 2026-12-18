import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/styles.css', ['styles.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/model.js', ['model.js', 'text/javascript']]
]);
createServer(async (req, res) => {
  const asset = assets.get(new URL(req.url ?? '/', 'http://localhost').pathname);
  if (!asset) { res.writeHead(404).end(); return; }
  try {
    const data = await readFile(new URL('../dist/' + asset[0], import.meta.url));
    res.writeHead(200, {'Content-Type': asset[1] + '; charset=utf-8', 'Cache-Control': 'no-store'}).end(data);
  } catch { res.writeHead(500).end(); }
}).listen(4173, '127.0.0.1', () => console.log('Vista previa: http://127.0.0.1:4173'));
