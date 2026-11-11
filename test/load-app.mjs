// Runs src/app.js (with the English messages put in, as the build does) in a minimal fake browser
// and returns the pure functions it exposes as window.SecureJSON. No page tool starts, so no DOM is needed.
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import en from '../src/i18n/en.mjs';
import { STRINGS_MARK, appStrings, toSource } from '../src/site.mjs';

const memoryStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

export async function loadApp() {
  const src = (await readFile(new URL('../src/app.js', import.meta.url), 'utf8')).replace(STRINGS_MARK, () => toSource(appStrings({ en }, 'en')));
  const noop = () => {};
  const document = {
    documentElement: { lang: 'en', dataset: {}, classList: { add: noop } },
    body: { dataset: {}, prepend: noop, appendChild: noop },
    fonts: { load: noop },
    addEventListener: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    createElement: () => ({ setAttribute: noop, append: noop, style: {} }),
  };
  const window = { document, location: { hostname: 'localhost', protocol: 'http:', origin: 'http://localhost' },
    localStorage: memoryStorage(), sessionStorage: memoryStorage(), performance: { getEntriesByType: () => [] },
    navigator: { languages: ['en-US'] }, atob, TextDecoder, TextEncoder };
  window.window = window.self = window.top = window;
  // The YAML page also loads js-yaml, which sets window.jsyaml.
  vm.createContext(window);
  vm.runInContext(await readFile(new URL('../src/vendor/js-yaml.js', import.meta.url), 'utf8'), window, { filename: 'src/vendor/js-yaml.js' });
  vm.runInContext(src, window, { filename: 'src/app.js' });
  return window.SecureJSON;
}
