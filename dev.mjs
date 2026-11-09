// Local preview: builds the site (readable, not minified), serves dist/ at http://localhost:8000
// and rebuilds whenever a file in src/ changes. Run with: npm run dev
// Only reachable from this computer. Development tool, not part of the published site.
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import { watch } from 'node:fs';
import path from 'node:path';

const PORT = +(process.env.PORT || 8000);
const DIST = path.resolve('dist');
const extra = process.argv.slice(2); // e.g. --only=en,de
const build = () => spawnSync(process.execPath, ['build.mjs', '--dev', ...extra], { stdio: 'inherit' }).status === 0;
build();

let timer;
watch('src', { recursive: true }, () => { clearTimeout(timer); timer = setTimeout(build, 150); });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png' };
http.createServer(async (req, res) => {
  let file = path.join(DIST, decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  if (!file.startsWith(DIST)) { res.writeHead(403); res.end(); return; }
  try {
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Serving http://localhost:${PORT}/ (Ctrl+C to stop)`));
