// Builds the publishable site into dist/: every page in every language, one app.js per language,
// the shared style.css, the static files and sitemap.xml.
//   npm run build        minified, for publishing
//   npm run dev          readable, rebuilt on every change, served at http://localhost:8000
import { transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { LANGS as ALL_LANGS, PAGES, SITE, UPDATED, parseContent, renderPage, toSource, appStrings, STRINGS_MARK } from './src/site.mjs';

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
  [/\.(src|srcset|action|formAction|ping|poster)\s*=/, 'setting .src/.srcset/.action/.ping/.poster'], [/\bserviceWorker\b/, 'service worker'],
  [/\bsetAttribute\s*\(\s*['"`](src|srcset|action|formaction|ping|poster|data)['"`]/i, 'setAttribute() of an address that loads'],
  [/\bcreateElement\s*\(\s*['"`](img|image|script|iframe|frame|link|style|audio|video|source|track|embed|object|form)['"`]/i, 'createElement() of an element that loads'],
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
// Hashes of the inline scripts: the Content-Security-Policy in dist/_headers allows exactly these.
const scriptHashes = new Set();
function checkHtml(page, where) {
  // Comments are ignored (commented-out code doesn't run). <pre> blocks are checked too: a tag inside
  // <pre> still loads or runs; code examples there must be written with &lt; so they stay text.
  const html = page.replace(/<!--[\s\S]*?-->/g, '');
  if (/<form\b/i.test(html)) problems.push(`${where}: has a <form>`);
  if (/<[a-z][^>]*\sping\s*=/i.test(html)) problems.push(`${where}: has a ping="" attribute`);
  if (/<meta\b[^>]*http-equiv\s*=\s*["']?refresh/i.test(html)) problems.push(`${where}: has a <meta http-equiv="refresh">`);
  // canonical and alternate links only name addresses; the browser doesn't fetch them.
  for (const m of html.matchAll(/<(link|img|iframe|frame|source|video|audio|track|embed|object|input)\b([^>]*)>/gi)) {
    if (/\brel\s*=\s*["'](canonical|alternate)["']/i.test(m[2])) continue;
    for (const a of m[2].matchAll(/(?:^|\s)(href|src|srcset|data|poster)\s*=\s*["']([^"']+)/gi)) {
      if (isExternal(a[2].trim().split(/\s/)[0])) problems.push(`${where}: <${m[1]}> loads ${a[2]}`);
    }
  }
  // The Content-Security-Policy (style-src 'self') blocks inline styles, so they would silently not apply.
  if (/<style\b|<[a-z][^>]*\sstyle\s*=/i.test(html)) problems.push(`${where}: has an inline style (the Content-Security-Policy blocks it; use a class in style.css)`);
  if (/<[a-z][^>]*\son[a-z]+\s*=/i.test(html)) problems.push(`${where}: has an inline event handler such as onclick="" (the Content-Security-Policy blocks it)`);
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const src = /\bsrc\s*=\s*["']([^"']+)/i.exec(m[1]);
    if (src) {
      if (isExternal(src[1])) problems.push(`${where}: loads a script from ${new URL(src[1], SITE).host}`);
    } else if (!/application\/ld\+json/i.test(m[1])) {
      checkJs(m[2], `${where} (inline script)`);
      scriptHashes.add(`'sha256-${createHash('sha256').update(m[2], 'utf8').digest('base64')}'`);
    }
  }
}
// Content-Security-Policy, the browser's own guard: even if code slipped past the checks above, the
// browser refuses every connection and loads nothing except this site's own files.
const csp = () => [
  "default-src 'none'", `script-src 'self' ${[...scriptHashes].sort().join(' ')}`, "style-src 'self'", "font-src 'self'",
  "img-src 'self' data:", "connect-src 'none'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ');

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
  // Tool pages: "using:" is the heading over the closed guide sections (see collapseSections in site.mjs).
  if (p.tool && c && !c.meta.using) problems.push(`src/content/${l.code}/${p.id}.html: missing "using:" at the top`);
  // Search results show about 160 characters of the description (Bing flags anything outside 25-160).
  const dl = c?.meta.description ? [...c.meta.description].length : 0;
  if (dl && (dl < 25 || dl > 160)) problems.push(`src/content/${l.code}/${p.id}.html: the description is ${dl} characters; keep it between 25 and 160`);
}
if (problems.length) stop('Build stopped: some translations are incomplete.');


// ---- Render everything in memory, check it, then write it ----
const files = new Map(); // path in dist -> content
const appSrc = await readFile('src/app.js', 'utf8');
const MARK = STRINGS_MARK;
if (!MARK.test(appSrc)) stop('Build stopped: the /*@STRINGS*/{}/*@END*/ marker is missing from src/app.js.');
for (const l of LANGS) {
  const code = appSrc.replace(MARK, () => toSource(appStrings(strings, l.code)));
  checkJs(code, `app.js (${l.code})`);
  files.set(l.dir + 'app.js', code);
  for (const p of PAGES) {
    const html = renderPage({ lang: l, page: p, strings: strings[l.code], content: content[l.code][p.id] });
    checkHtml(html, `${l.dir}${p.path}index.html`);
    files.set(l.dir + p.path + 'index.html', html);
  }
}
// js-yaml (MIT, https://github.com/nodeca/js-yaml), used by the JSON to YAML page only.
const yamlLib = await readFile('src/vendor/js-yaml.js', 'utf8');
checkJs(yamlLib, 'src/vendor/js-yaml.js');
files.set('js-yaml.js', yamlLib);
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
const headers = await readFile('src/static/_headers', 'utf8');
const CSP_LINE = /^(\s*Content-Security-Policy:).*$/m;
if (!CSP_LINE.test(headers)) stop('Build stopped: src/static/_headers has no Content-Security-Policy line for the build to fill in.');
await writeFile(`${OUT}/_headers`, headers.replace(CSP_LINE, (m, k) => `${k} ${csp()}`));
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
