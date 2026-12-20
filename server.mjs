// Мини-сервер для локального запуска: node server.mjs  →  http://localhost:5173
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT) || 5173;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
};

createServer(async (req, res) => {
  let path;
  try {
    path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  } catch {
    // кривой %-код в адресе (например /%E0%A4%A) — иначе исключение роняет сервер
    res.writeHead(400).end('Bad request'); return;
  }
  let file = join(root, path);
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  // папка раздела (stereo/, params/) — её index.html, как на GitHub Pages; без косой черты — перенаправляем
  try {
    if ((await stat(file)).isDirectory()) {
      if (!req.url.split('?')[0].endsWith('/')) { res.writeHead(301, { location: req.url.replace(/^([^?]*)/, '$1/') }).end(); return; }
      file = join(file, 'index.html');
    }
  } catch { /* нет такого — ответим 404 ниже */ }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Тетрадь: http://localhost:${port}`));
