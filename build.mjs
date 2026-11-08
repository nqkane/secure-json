// Builds the deployable site into dist/.
// Copies the site files and minifies app.js and style.css (shorter names, no comments or whitespace),
// keeping the /*! copyright */ notices. Run with: npm run build
import { transform } from 'esbuild';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';

const OUT = 'dist';
// Development-only files that must not be published.
const SKIP = new Set(['.git', '.gitignore', '.gitattributes', 'node_modules', OUT, 'package.json', 'package-lock.json', 'build.mjs', 'README.md', 'LICENSE']);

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
