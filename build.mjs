// Builds the deployable site into dist/.
// Copies the site files and minifies app.js and style.css (shorter names, no comments or whitespace),
// keeping the /*! copyright */ notices. Run with: npm run build
import { transform } from 'esbuild';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';

const OUT = 'dist';
// Development-only files that must not be published.
const SKIP = new Set(['.git', '.gitignore', '.gitattributes', 'node_modules', OUT, 'package.json', 'package-lock.json', 'build.mjs', 'README.md', 'LICENSE']);

// ---- Privacy guard: the site must never send user data anywhere, including to our own server. ----
// The build fails if the site's own code contains anything that can send data over the network.
// (Clipboard access stays on the device and is allowed.) Do not weaken this check to make a build pass.
const FORBIDDEN = [
  [/\bfetch\s*\(/, 'fetch()'], [/\bXMLHttpRequest\b/, 'XMLHttpRequest'], [/\bsendBeacon\b/, 'navigator.sendBeacon'],
  [/\bWebSocket\b/, 'WebSocket'], [/\bEventSource\b/, 'EventSource'], [/\bRTCPeerConnection\b/, 'WebRTC'],
  [/\bimportScripts\b/, 'importScripts'], [/\bimport\s*\(/, 'dynamic import()'], [/\bnew\s+(Image|Worker|SharedWorker)\s*\(/, 'new Image/Worker'],
  [/\.(src|action|ping)\s*=/, 'setting .src/.action/.ping'], [/\bserviceWorker\b/, 'service worker'],
];
// Third-party scripts a page may load. Only Google AdSense (commented out until approval).
const ALLOWED_SCRIPT_HOSTS = ['pagead2.googlesyndication.com'];
const problems = [];
async function htmlFiles(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...await htmlFiles(p)); else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}
const checkJs = (code, where) => FORBIDDEN.forEach(([re, name]) => { if (re.test(code)) problems.push(`${where}: uses ${name}`); });
checkJs(await readFile('app.js', 'utf8'), 'app.js');
for (const file of await htmlFiles('.')) {
  // Comments are ignored, so the commented-out AdSense snippet doesn't count until it is enabled.
  const html = (await readFile(file, 'utf8')).replace(/<!--[\s\S]*?-->/g, '').replace(/<pre[\s\S]*?<\/pre>/g, '');
  if (/<form\b/i.test(html)) problems.push(`${file}: has a <form>`);
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const src = /\bsrc\s*=\s*["']([^"']+)/i.exec(m[1]);
    if (src) {
      const url = new URL(src[1], 'https://securejson.com/');
      if (url.host !== 'securejson.com' && !ALLOWED_SCRIPT_HOSTS.includes(url.host)) problems.push(`${file}: loads a script from ${url.host}`);
    } else if (!/application\/ld\+json/i.test(m[1])) checkJs(m[2], `${file} (inline script)`);
  }
}
if (problems.length) {
  console.error('Build stopped: the site must never send user data over the network.\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log('Privacy check passed: no code that sends data.');

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT);
for (const name of await readdir('.')) {
  if (!SKIP.has(name)) await cp(name, `${OUT}/${name}`, { recursive: true });
}

for (const [file, loader] of [['app.js', 'js'], ['style.css', 'css']]) {
  const src = await readFile(file, 'utf8');
  const { code } = await transform(src, { loader, minify: true, legalComments: 'inline', ...(loader === 'js' ? { target: 'es2020' } : {}) });
  await writeFile(`${OUT}/${file}`, code);
  console.log(`${file}: ${src.length.toLocaleString()} -> ${code.length.toLocaleString()} bytes`);
}
console.log(`Built ${OUT}/`);
