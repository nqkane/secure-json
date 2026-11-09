// Builds the publishable site into dist/: every page in every language, one app.js per language,
// the shared style.css, the static files and sitemap.xml.
//   npm run build        minified, for publishing
//   npm run dev          readable, rebuilt on every change, served at http://localhost:8000
import { transform } from 'esbuild';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { LANGS as ALL_LANGS, PAGES, SITE, UPDATED, parseContent, renderPage } from './src/site.mjs';

const OUT = 'dist';
const DEV = process.argv.includes('--dev');
// --only=en,de builds just those languages, for working on a translation. Never publish such a build.
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const LANGS = only.length ? ALL_LANGS.filter((l) => l.code === 'en' || only.includes(l.code)) : ALL_LANGS;
const problems = [];

// ---- Privacy guard: the site must never send user data anywhere, including to our own server. ----
// The build fails if the site's code contains anything that can send data over the network.
// (Clipboard access stays on the device and is allowed.) Do not weaken this check to make a build pass.
const FORBIDDEN = [
  [/\bfetch\s*\(/, 'fetch()'], [/\bXMLHttpRequest\b/, 'XMLHttpRequest'], [/\bsendBeacon\b/, 'navigator.sendBeacon'],
  [/\bWebSocket\b/, 'WebSocket'], [/\bEventSource\b/, 'EventSource'], [/\bRTCPeerConnection\b/, 'WebRTC'],
  [/\bimportScripts\b/, 'importScripts'], [/\bimport\s*\(/, 'dynamic import()'], [/\bnew\s+(Image|Worker|SharedWorker)\s*\(/, 'new Image/Worker'],
  [/\.(src|action|ping)\s*=/, 'setting .src/.action/.ping'], [/\bserviceWorker\b/, 'service worker'],
];
const checkJs = (code, where) => FORBIDDEN.forEach(([re, name]) => { if (re.test(code)) problems.push(`${where}: uses ${name}`); });
// Pages may not load anything (scripts, styles, fonts, images, frames, media) from another server:
// even a font request tells that server who is visiting.
const isExternal = (ref) => {
  const url = new URL(ref, SITE);
  return url.protocol !== 'data:' && url.host !== new URL(SITE).host;
};
function checkCss(css, where) {
  if (/@import\b/i.test(css)) problems.push(`${where}: uses @import`);
  for (const m of css.matchAll(/url\(\s*["']?([^"')\s]+)/gi)) if (isExternal(m[1])) problems.push(`${where}: loads ${m[1]}`);
}
function checkHtml(page, where) {
  // Comments are ignored (commented-out code doesn't run).
  // Code examples in <pre> blocks are text, not code that runs.
  const html = page.replace(/<!--[\s\S]*?-->/g, '').replace(/<pre[\s\S]*?<\/pre>/g, '');
  if (/<form\b/i.test(html)) problems.push(`${where}: has a <form>`);
  // canonical and alternate links only name addresses; the browser doesn't fetch them.
  for (const m of html.matchAll(/<(link|img|iframe|frame|source|video|audio|track|embed|object|input)\b([^>]*)>/gi)) {
    if (/\brel\s*=\s*["'](canonical|alternate)["']/i.test(m[2])) continue;
    for (const a of m[2].matchAll(/(?:^|\s)(href|src|srcset|data|poster)\s*=\s*["']([^"']+)/gi)) {
      if (isExternal(a[2].trim().split(/\s/)[0])) problems.push(`${where}: <${m[1]}> loads ${a[2]}`);
    }
  }
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>|\bstyle\s*=\s*"([^"]*)"/gi)) checkCss(m[1] ?? m[2], `${where} (inline style)`);
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const src = /\bsrc\s*=\s*["']([^"']+)/i.exec(m[1]);
    if (src) {
      if (isExternal(src[1])) problems.push(`${where}: loads a script from ${new URL(src[1], SITE).host}`);
    } else if (!/application\/ld\+json/i.test(m[1])) checkJs(m[2], `${where} (inline script)`);
  }
}

// ---- Load the languages and check every translation is complete ----
const strings = {};
for (const l of LANGS) strings[l.code] = (await import(pathToFileURL(`src/i18n/${l.code}.mjs`).href + '?' + Date.now())).default;
function sameShape(a, b, path, where) {
  if (typeof a === 'function' || typeof a === 'string') {
    if (typeof b !== 'function' && typeof b !== 'string') problems.push(`${where}: missing text for ${path}`);
    return;
  }
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || b.length !== a.length) problems.push(`${where}: ${path} needs ${a.length} items`);
    return;
  }
  for (const k of Object.keys(a)) {
    if (!b || !(k in b)) problems.push(`${where}: missing ${path ? path + '.' : ''}${k}`);
    else sameShape(a[k], b[k], (path ? path + '.' : '') + k, where);
  }
  for (const k of Object.keys(b || {})) if (!(k in a)) problems.push(`${where}: unknown key ${path ? path + '.' : ''}${k}`);
}
for (const l of LANGS) if (l.code !== 'en') sameShape(strings.en, strings[l.code], '', `src/i18n/${l.code}.mjs`);

const content = {};
for (const l of LANGS) {
  content[l.code] = {};
  for (const p of PAGES) {
    const file = `src/content/${l.code}/${p.id}.html`;
    try {
      content[l.code][p.id] = parseContent(await readFile(file, 'utf8'));
    } catch (e) { problems.push(`${file}: ${e.code === 'ENOENT' ? 'missing' : e.message}`); }
  }
}
for (const l of LANGS) for (const p of PAGES) {
  const en = content.en[p.id], c = content[l.code][p.id];
  if (en && c) for (const k of Object.keys(en.meta)) if (!c.meta[k]) problems.push(`src/content/${l.code}/${p.id}.html: missing "${k}:" at the top`);
}
if (problems.length) stop('Build stopped: some translations are incomplete.');

// The language's `app` strings as JavaScript source, to put into app.js.
function toSource(v) {
  if (typeof v === 'function') return v.toString();
  if (Array.isArray(v)) return '[' + v.map(toSource).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.entries(v).map(([k, x]) => JSON.stringify(k) + ':' + toSource(x)).join(',') + '}';
  return JSON.stringify(v);
}

// ---- Render everything in memory, check it, then write it ----
const files = new Map(); // path in dist -> content
const appSrc = await readFile('src/app.js', 'utf8');
const MARK = /\/\*@STRINGS\*\/\{\}\/\*@END\*\//;
if (!MARK.test(appSrc)) stop('Build stopped: the /*@STRINGS*/{}/*@END*/ marker is missing from src/app.js.');
for (const l of LANGS) {
  const code = appSrc.replace(MARK, () => toSource(strings[l.code].app));
  checkJs(code, `app.js (${l.code})`);
  files.set(l.dir + 'app.js', code);
  for (const p of PAGES) {
    const html = renderPage({ lang: l, page: p, strings: strings[l.code], content: content[l.code][p.id] });
    checkHtml(html, `${l.dir}${p.path}index.html`);
    files.set(l.dir + p.path + 'index.html', html);
  }
}
const css = await readFile('src/style.css', 'utf8');
checkCss(css, 'style.css');
if (problems.length) stop('Build stopped: the site must never send user data over the network.');
console.log('Privacy check passed: no code that sends data, nothing loaded from other servers.');

files.set('style.css', css);
files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${PAGES.filter((p) => p.canonical === undefined).flatMap((p) => LANGS.map((l) => `  <url><loc>${SITE + l.dir + p.path}</loc><lastmod>${UPDATED}</lastmod>
${LANGS.map((a) => `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${SITE + a.dir + p.path}"/>`).join('\n')}
  </url>`)).join('\n')}
</urlset>
`);

if (!DEV) {
  for (const [path, src] of files) {
    if (!/\.(js|css)$/.test(path)) continue;
    const loader = path.endsWith('.js') ? 'js' : 'css';
    const { code } = await transform(src, { loader, minify: true, legalComments: 'inline', ...(loader === 'js' ? { target: 'es2020' } : {}) });
    files.set(path, code);
  }
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT);
for (const name of await readdir('src/static')) await cp(`src/static/${name}`, `${OUT}/${name}`, { recursive: true });
for (const [path, data] of files) {
  const full = `${OUT}/${path}`;
  await mkdir(full.slice(0, full.lastIndexOf('/')), { recursive: true });
  await writeFile(full, data);
}
console.log(`Built ${OUT}/: ${LANGS.length} languages, ${PAGES.length} pages each${DEV ? ' (readable, not minified)' : ''}.`);

function stop(msg) {
  console.error(msg + '\n  ' + [...new Set(problems)].join('\n  '));
  process.exit(1);
}
