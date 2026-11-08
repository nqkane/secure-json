# JSON Workbench

A static website that beautifies, minifies, validates and compares JSON entirely in the browser. No server, no build step, no dependencies.

```
index.html     the tool + guide content (good for SEO and AdSense review)
app.js         all logic: validator, formatter, minifier, diff
style.css      shared styles, light + dark theme
about.html     about + contact page
privacy.html   privacy policy with the disclosures AdSense requires
ads.txt        AdSense seller file (fill in your publisher ID)
robots.txt     crawl rules + sitemap location
sitemap.xml    list of pages for Google Search Console
```

Run it locally: open `index.html` in a browser, or run `npx serve .` in this folder.

## 1. Make it yours (10 minutes)

Search and replace across all files:

| Find | Replace with |
|---|---|
| `https://example.com` | your domain, e.g. `https://jsonworkbench.dev` |
| `contact@example.com` | an email address you check |
| `JSON Workbench` | your site name, if you want a different one |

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
