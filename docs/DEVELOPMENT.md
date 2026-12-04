# Development

Notes for working on Secure JSON. For what the site is and its privacy guarantees, see the
[README](../README.md).

## Privacy rules

**Never send user data to any server, including our own.** Don't add analytics, error reporting or any
feature that sends editor contents over the network, and keep the About page (`/about/#privacy`) and
the privacy policy in sync with the code.

`npm run build` enforces this (see the README for the full list of checks). If the build stops, remove
the feature; never loosen the check. Even a font request tells another server who is visiting, so the
fonts are served from `src/static/fonts/`.

The build writes a strict `Content-Security-Policy` into `dist/_headers`. Inline scripts are allowed by
their hash, which the build computes, so they can change freely. Inline styles (`style=""`, `<style>`)
and inline event handlers (`onclick=""`) are blocked, and the build refuses them: use a class in
`style.css`, or set `element.style` from `app.js`.

## Project layout

```
src/
  site.mjs                  page templates, the list of languages (LANGS) and pages (PAGES)
  app.js                    all logic: validator, formatter, minifier, auto fix, diff, theme
  style.css                 shared styles, light + dark theme
  i18n/<lang>.mjs           interface text: menus, buttons, status and error messages (en.mjs is the reference)
  content/<lang>/*.html     the prose of each page, with its title and description at the top
  static/                   copied as is: robots.txt, _headers, llms.txt, icons, og/ (social preview images),
                            fonts/ (Fragment Mono and Schibsted Grotesk, SIL Open Font License),
                            licenses/ (full license texts of third-party code, served with the site)
  vendor/js-yaml.js         js-yaml 4.1.0 (MIT)
tools/                      og-card.html + icon.html: templates for the images; og-images.ps1 renders them
test/                       unit tests for the pure functions in app.js (npm test)
build.mjs                   build step: renders every page in every language into dist/
dev.mjs                     local preview server (npm run dev)
```

The build writes the site into `dist/` (every language has the same pages under its folder):

```
/                   JSON compare (diff): the home page
/json-compare/      the same page at a second address (canonical is /, left out of the sitemap)
/json-editor/       JSON editor (one-line commands)
/json-beautifier/   JSON formatter + validator (Beautify)
/json-minifier/     JSON minifier
/jwt-decoder/       JWT decoder: header, payload, claims, expiry (the token is never saved)
/json-to-csv/       JSON to CSV and CSV to JSON converter
/json-to-yaml/      JSON to YAML and YAML to JSON converter
/about/             about + contact
/privacy/           privacy policy
/fonts/             the two fonts, served from the site itself
sitemap.xml         generated: every page in every language, with alternates
```

Each tool has its own URL. The tool pages set
`<body data-tool="compare|edit|beautify|minify|jwt|csv|yaml">` and `app.js` starts the matching tool.
Each tool keeps its own input for the tab (`sj-beautify`, `sj-minify`, `sj-edit`, `sj-csvjson`,
`sj-csv`, `sj-yamljson`, `sj-yaml`, `sj-left`, `sj-right`), so a reload keeps it, but every tool starts
empty when you open it.

- **JWT decoder** never stores the token, not even in `sessionStorage`: a token is a password while it
  is valid. It only decodes; it doesn't verify signatures.
- **JSON to CSV** flattens nested objects into `a.b` columns and writes lists as JSON text in one cell;
  CSV to JSON reverses both, and reads numbers from the text so they stay exact.
- **JSON to YAML** is written from the exact JSON text (key order and numbers kept; text YAML could read
  as true, a number or a date is quoted).
- **YAML to JSON** uses js-yaml with YAML 1.2 rules and its own number types, so numbers are never
  rounded; merges are applied, several `---` documents become a list, and custom tags such as `!Ref`
  are dropped (values kept). To update js-yaml, replace `src/vendor/js-yaml.js` with the new
  `dist/js-yaml.js`, replace `src/static/licenses/js-yaml.txt` with its `LICENSE`, and run the tests.

Every tool page lists the other tools under its tool ("More free JSON tools", `cards` in
`src/i18n/<lang>.mjs`; the home page also has them as an `ItemList` in its structured data).

Every page lives in its own folder as `index.html`, which gives clean URLs on any static host. Links
and asset paths are relative (`../style.css`), so the site works at the root of any domain and when
opened from disk.

## Build and preview

```
npm install              # once: installs esbuild
npm run dev              # readable build, served at http://localhost:8000, rebuilt on every change
npm run build            # minified build for publishing, in dist/
npm test                 # unit tests: validator, auto fix, formatters, sort keys, compare, editor
node build.mjs --only=de # build English + German only, while working on a translation (never publish it)
```

Edit the files in `src/`; `dist/` is generated and not committed. Deploy `dist/` only.

The build also checks the translations and stops with a list of problems if a language file is
missing a text that `en.mjs` has, or a page is missing a content file or one of its title fields.

## Languages

English is the default and lives at the site root; the others have their own folder:

```
/      English        /ja/   日本語          /fr/   Français
/zh/   简体中文        /ko/   한국어          /it/   Italiano
/ru/   Русский        /vi/   Tiếng Việt      /pt/   Português (Brazilian, hreflang "pt")
/es/   Español        /de/   Deutsch         /pl/   Polski
                                             /nl/   Nederlands
```

Every page has a language menu (globe button in the header). Choosing a language saves it in the
visitor's browser (`localStorage` key `sj-lang`, nothing is sent anywhere); English pages then send
returning visitors to their saved language.

Visitors whose browser is set to one of the site's languages, on a page in another language, see a
small card offering the page in their language (`langBar` in `src/i18n/<lang>.mjs`). It reads only
`navigator.languages`, never the location, and sends nothing. It doesn't appear once a language has
been picked or the card has been closed (`localStorage` key `sj-lang-bar`), and it is marked
`data-nosnippet`. Each page lists its translations with `hreflang` tags, and `sitemap.xml` lists them
as alternates.

The translated privacy pages say that the English version prevails if the translations differ.

### Editing text

- **Interface text** (buttons, status messages, auto-fix explanations) is in `src/i18n/<lang>.mjs`.
  Change `en.mjs` first, then the same key in every other language. Placeholders such as `{n}` and
  `{line}` must stay. Texts with a count can use `plural(n, {one, few, many, other})`, where `#` is the
  number (Russian and Polish need `few` and `many`; Chinese, Japanese, Korean and Vietnamese only `other`).
  The auto-fix phrases are joined into one sentence, so each must read correctly after `willFix`.
- **Page text** is in `src/content/<lang>/<page>.html`. The block at the top holds `title:` and
  `description:` (plus `h1:` and the other fields the English file has). Write links to other pages
  as `href="@/json-minifier/"`; the build turns them into the right link for that language.

### Adding a language

1. Add it to `LANGS` in `src/site.mjs` (code, folder, `hreflang`, Open Graph locale, native name).
2. Copy `src/i18n/en.mjs` to `src/i18n/<code>.mjs` and translate every text.
3. Copy `src/content/en/` to `src/content/<code>/` and translate every page. Keep the privacy page's
   note that the English version prevails.
4. Run `npm run build`: it stops if anything is missing.

## Page metadata

- Each page has Open Graph and Twitter tags. Tool pages use their own preview image in
  `src/static/og/` (`compare`, `edit`, `beautify`, `minify`, `jwt`, `csv`, `yaml`), and every other page
  uses `site.png`. To change them, edit `tools/og-card.html` and run
  `powershell -File tools\og-images.ps1`, which renders 1200×630 PNGs with headless Chrome. The same
  script makes `icon-512.png` and `apple-touch-icon.png` from `tools/icon.html`.
- Structured data (JSON-LD) is built in `renderPage` in `src/site.mjs`: `Organization` and `WebSite`
  on each language's home page, `WebApplication` on tool pages.
- `src/static/llms.txt` describes the site for AI assistants. Update it when a tool is added.
- If the domain ever changes, update `OFFICIAL_HOST` in `app.js`.

## Deployment

The site is hosted on Cloudflare Pages, which applies `_headers` (Netlify does too; GitHub Pages
ignores it). Build command: `npm run build`. Output directory: `dist`.
