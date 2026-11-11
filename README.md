# Secure JSON

Private JSON tools at **https://securejson.com**: a static website that compares, edits, beautifies,
minifies, validates and fixes JSON, and converts it to CSV and YAML, entirely in the browser. No server.
The only library is js-yaml 4.1.0 (MIT, `src/vendor/js-yaml.js`, loaded on the YAML page only); one small
build step minifies the code for publishing.

Proprietary, all rights reserved. See `LICENSE`.

**The promise the whole site is built on: the JSON people paste never leaves their browser.** It is
never uploaded, logged or collected. Pasted JSON is kept in `sessionStorage` (this tab only) unless the
visitor ticks "Keep my JSON after closing the tab" (then also `localStorage`, on their device). Keep
it that way: never add analytics, error reporting or any feature that sends editor contents over the
network, and keep the About page (`/about/#privacy`) and privacy policy in sync with the code.

**Rule: never send user data to any server, including our own.** `npm run build` enforces it: the
build stops if `app.js`, `src/vendor/js-yaml.js` or an inline script uses `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket`,
`EventSource`, WebRTC, workers, dynamic `import()`, or sets `.src`/`.action`/`.ping`, if a page has a
`<form>`, or if a page or `style.css` loads anything (script, stylesheet, font, image, frame, media) from
any domain other than securejson.com. Even a font request tells another server who is visiting, so the
fonts are served from `src/static/fonts/` too.
If the build stops, remove the feature; never loosen the check.

The browser enforces the same rule: the build writes a strict `Content-Security-Policy` into
`dist/_headers` (`connect-src 'none'`, and only this site's own scripts, styles, fonts and images).
Inline scripts are allowed by their hash, which the build computes, so they can change freely. Inline
styles (`style=""`, `<style>`) and inline event handlers (`onclick=""`) are blocked, and the build
refuses them: use a class in `style.css`, or set `element.style` from `app.js`.

### Languages

The site is available in 13 languages. English is the default and lives at the site root; the others
have their own folder:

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

Visitors whose browser is set to one of the site's languages, on a page in another language, see a small
card in the corner offering the page in their language (`langBar` in `src/i18n/<lang>.mjs`, written in
that language). It reads only the browser's language setting (`navigator.languages`), never the
location, and sends nothing. It doesn't appear once a language has been picked in the menu or in the
card, or the card has been closed (`localStorage` key `sj-lang-bar`). Closing it doesn't redirect
anything; it just stops the suggestion. Google is told not to use its text in snippets (`data-nosnippet`). Each page lists its translations with `hreflang` tags,
and `sitemap.xml` lists them as alternates, so Google shows people the right language.

The translated privacy pages say that the English version prevails if the translations differ.

### Project layout

```
src/
  site.mjs                  page templates, the list of languages (LANGS) and pages (PAGES)
  app.js                    all logic: validator, formatter, minifier, auto fix, diff, theme
  style.css                 shared styles, light + dark theme
  i18n/<lang>.mjs           interface text: menus, buttons, status and error messages (en.mjs is the reference)
  content/<lang>/*.html     the prose of each page, with its title and description at the top
  static/                   copied as is: robots.txt, _headers, llms.txt, icons, og/ (social preview images),
                            fonts/ (Fragment Mono and Schibsted Grotesk, SIL Open Font License)
tools/                      og-card.html + icon.html: templates for the images; og-images.ps1 renders them
test/                       unit tests for the pure functions in app.js (npm test)
build.mjs                   build step: renders every page in every language into dist/
dev.mjs                     local preview server (npm run dev)
LICENSE                     proprietary license (not published to the site)
```

The build writes this site into `dist/` (every language has the same pages under its folder):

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

Each tool has its own URL, so Google can rank it for its own searches. The tool pages set
`<body data-tool="compare|edit|beautify|minify|jwt|csv|yaml">` and `app.js` starts the matching tool. Each tool keeps
its own input for the tab (`sj-beautify`, `sj-minify`, `sj-edit`, `sj-csvjson`, `sj-csv`, `sj-yamljson`, `sj-yaml`, `sj-left`,
`sj-right`), so a reload keeps it, but every tool starts empty when you open it. The JWT decoder never
stores the token, not even in `sessionStorage`: a token is a password while it is valid. It only
decodes; it doesn't verify signatures. JSON to CSV flattens nested
objects into `a.b` columns and writes lists as JSON text in one cell; CSV to JSON reverses both, and
reads numbers from the text so they stay exact. JSON to YAML is written from the exact JSON text (key
order and numbers kept; text YAML could read as true, a number or a date is quoted). YAML to JSON uses
js-yaml with YAML 1.2 rules and its own number types, so numbers are never rounded; merges are applied,
several `---` documents become a list, and custom tags such as `!Ref` are dropped (values kept). To
update js-yaml, replace `src/vendor/js-yaml.js` with the new `dist/js-yaml.js` and run the tests.

Every tool page lists the other tools under its tool ("More free JSON tools", `cards` in
`src/i18n/<lang>.mjs`; the home page also has them as an `ItemList` in its structured data), so
visitors and search engines find every tool from whichever page they land on.

Every page lives in its own folder as `index.html`, which gives clean URLs on any static host. Links
and asset paths are relative (`../style.css`), so the site works at the root of any domain and when
opened from disk.

### Build and preview

```
npm install              # once: installs esbuild
npm run dev              # readable build, served at http://localhost:8000, rebuilt on every change
npm run build            # minified build for publishing, in dist/
npm test                 # unit tests: validator, auto fix, formatters, sort keys, compare, editor
node build.mjs --only=de # build English + German only, while working on a translation (never publish it)
```

Edit the files in `src/`; `dist/` is generated and not committed. Publish `dist/`, never the project
folder (it contains the readable source, README and LICENSE).

The build also checks the translations and stops with a list of problems if a language file is
missing a text that `en.mjs` has, or a page is missing a content file or one of its title fields.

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

### Search and sharing

- Titles put the search term first and the brand last (`JSON Minifier: … | Secure JSON`), in each
  language's own wording (`JSON vergleichen`, `JSON 对比`). The home page is the compare tool, so its
  title targets "JSON compare" too (`JSON Compare: Diff Two JSON Files Online | Secure JSON`): one
  focused title ranks better than one that names every tool.
- Headings carry the search terms as well. On tool pages, `using:` (top of the content file) is the
  heading over the guide sections, such as "How to minify JSON", and the questions heading names the
  tool ("JSON minifier FAQ"), not just "Questions".
- The beautifier page is also the JSON validator: one page, one home card and one footer link
  ("JSON beautifier & validator"). Its first guide section, "How to beautify and validate JSON", keeps
  the id `validate` for old links. About and the other three tools link to `@/json-beautifier/`, with
  "JSON validator" (in each language) as the link text. Keep those links when you rewrite a page.
- Each page has Open Graph and Twitter tags. Tool pages use their own preview image in
  `src/static/og/` (`compare`, `edit`, `beautify`, `minify`, `jwt`, `csv`, `yaml`), and every other page uses `site.png`.
  To change them, edit `tools/og-card.html` and run `powershell -File tools\og-images.ps1`, which
  renders 1200×630 PNGs with headless Chrome. The same script makes `icon-512.png` and
  `apple-touch-icon.png` from `tools/icon.html`.
- Structured data (JSON-LD) is built in `renderPage` in `src/site.mjs`: `Organization` and `WebSite`
  on each language's home page, `WebApplication` on tool pages.
- `src/static/llms.txt` describes the site for AI assistants. Update it when a tool is added.
- compare/edit/beautify/minify.securejson.com are short links that redirect (301, set up in
  Cloudflare) to the matching page, so all links count for securejson.com.

### Protection against copies

Client-side code can always be copied, so these raise the bar rather than make copying impossible:

- **Legal.** `LICENSE` reserves all rights, every footer says so, and the code starts with a
  copyright notice that the build keeps. A copy hosted elsewhere can be taken down with a DMCA notice
  to its host and to Google (search "Google DMCA removal request").
- **Copy notice.** On any domain other than securejson.com (or localhost / `file://`), `app.js` shows
  a banner saying the page is not the official site and linking to the original. The check runs in the
  browser and sends nothing. Cloudflare preview URLs (`*.pages.dev`) show the banner too; that's expected.
  If the domain ever changes, update `OFFICIAL_HOST` in `app.js`.
- **No embedding.** `_headers` forbids other sites from showing these pages in an iframe. `app.js`
  also hides the tools when embedded by another site, for hosts that ignore `_headers`.
- **Search credit.** Every page has a canonical URL on securejson.com, so copies that keep the tags
  credit the original.
- **Minified code.** The build shortens names and strips comments, so the published code is hard to
  read or modify. It is not heavily obfuscated, on purpose, so security-minded users can still check
  that nothing is sent anywhere.

## 1. Email

The site lists `contact@securejson.com`. Make that address work, for example with Cloudflare Email
Routing (free), which forwards it to your own inbox.

## 2. Host it (free)

The domain is `securejson.com`. Cloudflare Pages is the recommended host because it applies `_headers`:

1. Push this repository to GitHub (keep the repository private).
2. In Cloudflare, go to Workers & Pages → Create → Pages → Connect to Git, pick the repo.
   Build command: `npm run build`. Output directory: `dist`.
3. Under Custom domains, add `securejson.com` (and `www.securejson.com`). HTTPS is set up automatically.

Netlify works the same way (it also reads `_headers`). GitHub Pages ignores `_headers`; the in-page
framing guard still applies there.

## 3. Get indexed by Google

1. Add the site to Google Search Console and submit `https://securejson.com/sitemap.xml`.
2. Wait until pages show as indexed (usually days to a couple of weeks).

## Realistic expectations

Growth usually comes from search traffic to helpful articles, so keep publishing content that answers
real questions. Many established JSON formatters compete for the same searches.
