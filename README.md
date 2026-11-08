# Secure JSON

Private JSON tools: a static website that beautifies, minifies, validates, fixes and compares JSON
entirely in the browser. No server, no build step, no dependencies.

**The promise the whole site is built on: the JSON people paste never leaves their browser.** It is
never uploaded, logged or collected. Pasted JSON is kept in `sessionStorage` (this tab only) unless the
visitor ticks "Keep my JSON after closing the tab" (then also `localStorage`, on their device). Keep
it that way: never add analytics, error reporting or any feature that sends editor contents over the
network, and keep the About page (`/about/#privacy`) and privacy policy in sync with the code.

```
index.html                  /                  JSON formatter + validator (Beautify)
json-minifier/index.html    /json-minifier/    JSON minifier
json-compare/index.html     /json-compare/     JSON compare (diff)
guides/index.html           /guides/           list of articles
guides/<slug>/index.html    /guides/<slug>/    one article per folder
about/index.html            /about/            about + contact
privacy/index.html          /privacy/          privacy policy with the disclosures AdSense requires
app.js                      all logic: validator, formatter, minifier, diff, theme
style.css                   shared styles, light + dark theme
ads.txt                     AdSense seller file (fill in your publisher ID)
robots.txt                  crawl rules + sitemap location
sitemap.xml                 list of pages for Google Search Console
```

Each tool has its own URL, so Google can rank it for its own searches. The tool pages set
`<body data-tool="beautify|minify|compare">` and `app.js` starts the matching tool. Beautify and
Minify share the saved input, so switching between them keeps your JSON.

Every page lives in its own folder as `index.html`, which gives clean URLs on any static host. Links
and asset paths are relative (`../style.css`), so the site works at the root of any domain.

Run it locally by opening `index.html` in a browser, or with a static server from this folder
(`npx serve .`). Links point to folders (`json-minifier/`) so the live site has clean URLs; when a page
is opened from disk (`file://`), `app.js` rewrites them to `json-minifier/index.html` so they still work.

### Adding a guide

1. Copy `guides/fix-json-errors/` to `guides/<new-slug>/` and replace the content, title, description,
   canonical URL and JSON-LD.
2. Add it to the list in `guides/index.html` and to `sitemap.xml`.
3. Link to it from a related tool page or guide.

## 1. Make it yours (10 minutes)

Search and replace across all files:

| Find | Replace with |
|---|---|
| `https://example.com` | your domain, e.g. `https://securejson.dev` (check availability) |
| `contact@example.com` | an email address you check |
| `Secure JSON` | your site name, if you want a different one |

## 2. Buy a domain and host it (free hosting)

AdSense works best with a domain you own (about $10/year from Cloudflare Registrar, Namecheap, Porkbun and others). Free subdomains such as `*.github.io` or `*.pages.dev` are hard or impossible to get approved, because you need `ads.txt` at the root of the domain.

Any static host works. Cloudflare Pages is a good choice:

1. Put this folder in a GitHub repository.
2. In Cloudflare, go to Workers & Pages → Create → Pages → Connect to Git, pick the repo. Build command: none. Output directory: `/`.
3. Under Custom domains, add your domain. HTTPS is set up automatically.

Netlify (drag the folder onto app.netlify.com/drop) and Vercel work the same way.

## 3. Get indexed by Google

1. Add the site to Google Search Console and submit `https://yourdomain/sitemap.xml`.
2. Wait until pages show as indexed (usually days to a couple of weeks).

## 4. Apply for AdSense

1. Sign up at adsense.google.com (you must be 18+) and add your domain.
2. Google gives you a verification snippet. Paste it in the `<head>` of `index.html` (the commented `adsbygoogle.js` line is already there: uncomment it and put in your `ca-pub-...` ID).
3. Put your publisher ID in `ads.txt` (replace `pub-XXXXXXXXXXXXXXXX`, keep the rest of the line).
4. Redeploy, then click "Request review" in AdSense. Review usually takes from a few days to a few weeks.

**Tip:** single-tool sites are often rejected for "low value content". Before applying, add a few genuinely useful articles, for example "How to fix 'Unexpected token' in JSON", "JSON vs YAML", "How to pretty-print JSON in Python, JavaScript and the command line". Each as its own page, linked from the footer and added to `sitemap.xml`.

## 5. After approval

- **Auto ads**: simplest option. Keep the head script and turn on Auto ads in the AdSense dashboard; Google decides where ads go.
- **Manual ad units**: create units in AdSense (Ads → By ad unit), then uncomment `AD SLOT 1` and `AD SLOT 2` in `index.html` and paste your `data-ad-client` and `data-ad-slot` values.
- **Consent (EEA, UK, Switzerland)**: Google requires a Google-certified consent tool for visitors from these regions. The easiest one is free and built in: AdSense → Privacy & messaging → European regulations message. Publish it for your site.
- Keep ads away from the Copy, Download and mode buttons. Ads placed where people click by accident break AdSense policy and can get your account closed. Never click your own ads.

## Realistic expectations

Revenue depends almost entirely on traffic. Developer tools earn relatively well per visitor, but many established JSON formatters compete for the same searches. Growth usually comes from search traffic to helpful articles, so keep publishing content that answers real questions.
