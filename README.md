# Secure JSON

Private JSON tools at **https://securejson.com**: a static website that beautifies, minifies,
validates, fixes and compares JSON entirely in the browser. No server and no runtime dependencies;
one small build step minifies the code for publishing.

Proprietary, all rights reserved. See `LICENSE`.

**The promise the whole site is built on: the JSON people paste never leaves their browser.** It is
never uploaded, logged or collected. Pasted JSON is kept in `sessionStorage` (this tab only) unless the
visitor ticks "Keep my JSON after closing the tab" (then also `localStorage`, on their device). Keep
it that way: never add analytics, error reporting or any feature that sends editor contents over the
network, and keep the About page (`/about/#privacy`) and privacy policy in sync with the code.

**Rule: never send user data to any server, including our own.** `npm run build` enforces it: the
build stops if `app.js` or an inline script uses `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket`,
`EventSource`, WebRTC, workers, dynamic `import()`, or sets `.src`/`.action`/`.ping`, if a page has a
`<form>`, or if a page loads a script from any domain other than securejson.com and Google AdSense.
If the build stops, remove the feature; never loosen the check.

### Languages

The site is available in 10 languages. English is the default and lives at the site root; the others
have their own folder:

```
/      English        /ja/   日本語          /fr/   Français
/zh/   简体中文        /ko/   한국어          /it/   Italiano
/ru/   Русский        /vi/   Tiếng Việt
/es/   Español        /de/   Deutsch
```

Every page has a language menu (globe button in the header). Choosing a language saves it in the
visitor's browser (`localStorage` key `sj-lang`, nothing is sent anywhere); English pages then send
returning visitors to their saved language. Each page lists its translations with `hreflang` tags,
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
  static/                   copied as is: ads.txt, robots.txt, _headers
build.mjs                   build step: renders every page in every language into dist/
dev.mjs                     local preview server (npm run dev)
LICENSE                     proprietary license (not published to the site)
```

The build writes this site into `dist/` (every language has the same pages under its folder):

```
/                   JSON formatter + validator (Beautify)
/json-minifier/     JSON minifier
/json-compare/      JSON compare (diff)
/guides/            list of articles, one folder per article under it
/about/             about + contact
/privacy/           privacy policy with the disclosures AdSense requires
sitemap.xml         generated: every page in every language, with alternates
```

Each tool has its own URL, so Google can rank it for its own searches. The tool pages set
`<body data-tool="beautify|minify|compare">` and `app.js` starts the matching tool. Beautify and
Minify share the saved input, so switching between them keeps your JSON.

Every page lives in its own folder as `index.html`, which gives clean URLs on any static host. Links
and asset paths are relative (`../style.css`), so the site works at the root of any domain and when
opened from disk.

### Build and preview

```
npm install              # once: installs esbuild
npm run dev              # readable build, served at http://localhost:8000, rebuilt on every change
npm run build            # minified build for publishing, in dist/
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
  number (Russian needs `few` and `many`; Chinese, Japanese, Korean and Vietnamese only `other`).
  The auto-fix phrases are joined into one sentence, so each must read correctly after `willFix`.
- **Page text** is in `src/content/<lang>/<page>.html`. The block at the top holds `title:` and
  `description:` (plus `h1:` and the other fields the English file has). Write links to other pages
  as `href="@/json-minifier/"`; the build turns them into the right link for that language.
- In HTML content, write a literal backslash-u sequence as `&#92;u` (for example `&#92;uFEFF`).

### Adding a language

1. Add it to `LANGS` in `src/site.mjs` (code, folder, `hreflang`, Open Graph locale, native name).
2. Copy `src/i18n/en.mjs` to `src/i18n/<code>.mjs` and translate every text.
3. Copy `src/content/en/` to `src/content/<code>/` and translate every page. Keep the privacy page's
   note that the English version prevails.
4. Run `npm run build`: it stops if anything is missing.

### Adding a guide

1. Add its slug to `GUIDE_SLUGS` in `src/site.mjs`.
2. Write `src/content/en/guides/<slug>.html` (copy an existing guide for the fields at the top), then
   the same file in every other language.
3. Add it to the list in each language's `guides.html`, and link to it from a related tool page or
   guide. The sitemap is generated, so there is nothing else to update.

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

### Adding a guide

1. Copy `guides/fix-json-errors/` to `guides/<new-slug>/` and replace the content, title, description,
   canonical URL and JSON-LD.
2. Add it to the list in `guides/index.html` and to `sitemap.xml`.
3. Link to it from a related tool page or guide.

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

## 4. Apply for AdSense

1. Sign up at adsense.google.com (you must be 18+) and add your domain.
2. Google gives you a verification snippet. The commented `adsbygoogle.js` line is already in `ADSENSE_HEAD` in `src/site.mjs` (it goes into every page's `<head>`): uncomment it and put in your `ca-pub-...` ID.
3. Put your publisher ID in `src/static/ads.txt` (replace `pub-XXXXXXXXXXXXXXXX`, keep the rest of the line).
4. Redeploy, then click "Request review" in AdSense. Review usually takes from a few days to a few weeks.

**Tip:** single-tool sites are often rejected for "low value content". Before applying, add a few genuinely useful articles, for example "How to fix 'Unexpected token' in JSON", "JSON vs YAML", "How to pretty-print JSON in Python, JavaScript and the command line". The five guides under `/guides/` cover these, in every language.

## 5. After approval

- **Auto ads**: simplest option. Keep the head script and turn on Auto ads in the AdSense dashboard; Google decides where ads go.
- **Manual ad units**: create units in AdSense (Ads → By ad unit), then uncomment `AD_SLOT_1` and `AD_SLOT_2` in `src/site.mjs` and paste your `data-ad-client` and `data-ad-slot` values.
- **Consent (EEA, UK, Switzerland)**: Google requires a Google-certified consent tool for visitors from these regions. The easiest one is free and built in: AdSense → Privacy & messaging → European regulations message. Publish it for your site.
- Keep ads away from the Copy, Download and mode buttons. Ads placed where people click by accident break AdSense policy and can get your account closed. Never click your own ads.

## Realistic expectations

Revenue depends almost entirely on traffic. Developer tools earn relatively well per visitor, but many established JSON formatters compete for the same searches. Growth usually comes from search traffic to helpful articles, so keep publishing content that answers real questions.
