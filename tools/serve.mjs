// Pelayan statik setempat tanpa kebergantungan (untuk pembangunan dan ujian pelayar).
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
export function startServer({ root, port = 0 } = {}) {
  const base = resolve(root);
  const server = http.createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const file = resolve(join(base, normalize(p)));
      if (file !== base && !file.startsWith(base + sep)) { res.writeHead(403).end('Forbidden'); return; }
      const s = await stat(file);
      if (!s.isFile()) throw new Error('bukan fail');
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(await readFile(file));
    } catch { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Tidak dijumpai'); }
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ server, port: server.address().port, close: () => new Promise((r) => server.close(r)) })));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
  startServer({ root, port: Number(process.env.PORT) || 8080 }).then(({ port }) => console.log(`Melayan ${root} di http://localhost:${port}/diagnostics.html`));
}
