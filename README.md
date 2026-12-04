# Secure JSON

**https://securejson.com**: free JSON tools that run entirely in your browser.

- **Compare**: diff two JSON documents, with line numbers
- **Edit**: change JSON with one-line commands
- **Beautify & validate**: format JSON, find errors and fix common ones automatically
- **Minify**: compress JSON to one line
- **JWT decoder**: read a token's header, payload, claims and expiry
- **JSON ↔ CSV** and **JSON ↔ YAML** converters

Numbers are kept exact (large integers and long decimals are never rounded). The site is available in
13 languages.

## Your JSON never leaves your browser

There is no server-side code. What you paste is never uploaded, logged or collected. It is kept in
`sessionStorage` (this tab only), or in `localStorage` on your device if you tick "Keep my JSON after
closing the tab". There are no analytics, no ads, no error reporting and no third-party requests, not
even for fonts.

This is enforced in two places, and you can check both in this repository:

1. **At build time.** `build.mjs` refuses to build if the code uses `fetch`, `XMLHttpRequest`,
   `sendBeacon`, `WebSocket`, `EventSource`, WebRTC, workers or dynamic `import()`, sets
   `.src`/`.action`/`.ping`, contains a `<form>`, or loads anything (script, stylesheet, font, image,
   frame, media) from another domain.
2. **In the browser.** The build writes a strict `Content-Security-Policy` (`connect-src 'none'`, and
   only the site's own scripts, styles, fonts and images), so the browser itself blocks any request
   the code might try to make.

The only third-party library is [js-yaml](https://github.com/nodeca/js-yaml) 4.1.0 (MIT), vendored in
`src/vendor/js-yaml.js` and loaded on the YAML page only.

## Build and run locally

Requires Node.js.

```
npm install      # once: installs esbuild
npm run dev      # readable build at http://localhost:8000, rebuilt on every change
npm run build    # minified build in dist/
npm test         # unit tests
```

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for the project layout, translations and deployment.

## Feedback

Bug reports and suggestions are welcome in [Issues](../../issues). Please open an issue before sending
a pull request.

## License

Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE). You may use, study, change
and share this code for personal and other noncommercial purposes. Charities, schools and public bodies
count as noncommercial. **Commercial use requires written permission:** contact
contact@securejson.com.

The license covers copyright and patents only. It does not grant any rights to the name
"Secure JSON" or its logo, so please don't use them for a copy or present a copy as the official site.

Third-party parts keep their own licenses: js-yaml (MIT, `src/vendor/js-yaml.js`, full license in
`src/static/licenses/js-yaml.txt`, served at `/licenses/js-yaml.txt`) and the fonts Fragment Mono and
Schibsted Grotesk (SIL Open Font License, `src/static/fonts/`).
