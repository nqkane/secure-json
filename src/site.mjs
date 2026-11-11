// Page templates. build.mjs renders every page in every language with these.
// Text comes from src/i18n/<lang>.mjs (shared interface text) and src/content/<lang>/<page>.html
// (the prose of each page, with its title and description in a comment at the top).

export const SITE = 'https://securejson.com/';
export const UPDATED = '2026-11-10';

// Languages in the order of the language menu. English is the default and lives at the site root.
export const LANGS = [
  { code: 'en', dir: '', hreflang: 'en', og: 'en_US', name: 'English' },
  { code: 'zh', dir: 'zh/', hreflang: 'zh-Hans', og: 'zh_CN', name: '简体中文' },
  { code: 'ru', dir: 'ru/', hreflang: 'ru', og: 'ru_RU', name: 'Русский' },
  { code: 'es', dir: 'es/', hreflang: 'es', og: 'es_ES', name: 'Español' },
  { code: 'ja', dir: 'ja/', hreflang: 'ja', og: 'ja_JP', name: '日本語' },
  { code: 'ko', dir: 'ko/', hreflang: 'ko', og: 'ko_KR', name: '한국어' },
  { code: 'vi', dir: 'vi/', hreflang: 'vi', og: 'vi_VN', name: 'Tiếng Việt' },
  { code: 'de', dir: 'de/', hreflang: 'de', og: 'de_DE', name: 'Deutsch' },
  { code: 'fr', dir: 'fr/', hreflang: 'fr', og: 'fr_FR', name: 'Français' },
  { code: 'it', dir: 'it/', hreflang: 'it', og: 'it_IT', name: 'Italiano' },
  { code: 'pt', dir: 'pt/', hreflang: 'pt', og: 'pt_BR', name: 'Português' },
  { code: 'pl', dir: 'pl/', hreflang: 'pl', og: 'pl_PL', name: 'Polski' },
  { code: 'nl', dir: 'nl/', hreflang: 'nl', og: 'nl_NL', name: 'Nederlands' },
];

// `id` names the content file. A page with `canonical` is a second address for another page: it works
// the same, but tells search engines the canonical address and is left out of the sitemap.
export const PAGES = [
  { id: 'compare', path: '', tool: 'compare' },
  { id: 'compare', path: 'json-compare/', tool: 'compare', canonical: '' },
  { id: 'editor', path: 'json-editor/', tool: 'edit' },
  { id: 'formatter', path: 'json-beautifier/', tool: 'beautify' },
  { id: 'minifier', path: 'json-minifier/', tool: 'minify' },
  { id: 'jwt', path: 'jwt-decoder/', tool: 'jwt' },
  { id: 'csv', path: 'json-to-csv/', tool: 'csv' },
  { id: 'yaml', path: 'json-to-yaml/', tool: 'yaml' },
  { id: 'about', path: 'about/' },
  { id: 'privacy', path: 'privacy/' },
];

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Relative link from one page (site path such as "de/about/") to another ("de/json-minifier/").
export const rel = (from, to) => '../'.repeat(from.split('/').filter(Boolean).length) + to || './';

// A language's `app` strings as JavaScript source, to put into app.js in place of its
// /*@STRINGS*/{}/*@END*/ marker (build.mjs, and the tests in test/).
export const STRINGS_MARK = /\/\*@STRINGS\*\/\{\}\/\*@END\*\//;
// The messages app.js gets for one language: that language's `app` texts, plus every language's
// `langBar` (the bar suggesting the visitor's browser language is written in that language).
// `all` maps language codes to their language files.
export const appStrings = (all, code) => ({
  ...all[code].app,
  langBars: Object.fromEntries(Object.entries(all).map(([c, s]) => [c, s.langBar])),
});
export function toSource(v) {
  if (typeof v === 'function') return v.toString();
  if (Array.isArray(v)) return '[' + v.map(toSource).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.entries(v).map(([k, x]) => JSON.stringify(k) + ':' + toSource(x)).join(',') + '}';
  return JSON.stringify(v);
}

// Content file: "<!--\nkey: value\n...\n-->\nbody". Links written as href="@/path/" point to that page
// in the same language.
export function parseContent(src) {
  const m = /^<!--\n([\s\S]*?)\n-->\n/.exec(src);
  if (!m) throw new Error('missing the <!-- title/description --> block at the top');
  const meta = {};
  for (const line of m[1].split('\n')) {
    const k = line.indexOf(':');
    if (k > 0) meta[line.slice(0, k).trim()] = line.slice(k + 1).trim();
  }
  return { meta, body: src.slice(m[0].length) };
}

const ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%232563EB'/%3E%3Cstop offset='1' stop-color='%2306B6D4'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='32' height='32' rx='7' fill='url(%23g)'/%3E%3Cg transform='translate(3.2 3.2) scale(1.0667)'%3E%3Cpath d='M7.6 3.8c-2 0-3 1-3 3v2.7c0 1.3-.6 2.1-1.8 2.5 1.2.4 1.8 1.2 1.8 2.5v2.7c0 2 1 3 3 3M16.4 3.8c2 0 3 1 3 3v2.7c0 1.3.6 2.1 1.8 2.5-1.2.4-1.8 1.2-1.8 2.5v2.7c0 2-1 3-3 3' fill='none' stroke='%23fff' stroke-width='2.3' stroke-linecap='round' stroke-linejoin='round'/%3E%3Ccircle cx='12' cy='10.1' r='2.6' fill='%23fff'/%3E%3Cpath d='M10.7 11.4h2.6l.9 5.1h-4.4z' fill='%23fff'/%3E%3C/g%3E%3C/svg%3E";
const SHIELD = '<svg viewBox="0 0 24 24" width="23" height="23"><path d="M7.6 3.8c-2 0-3 1-3 3v2.7c0 1.3-.6 2.1-1.8 2.5 1.2.4 1.8 1.2 1.8 2.5v2.7c0 2 1 3 3 3M16.4 3.8c2 0 3 1 3 3v2.7c0 1.3.6 2.1 1.8 2.5-1.2.4-1.8 1.2-1.8 2.5v2.7c0 2-1 3-3 3" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="10.1" r="2.6" fill="currentColor"/><path d="M10.7 11.4h2.6l.9 5.1h-4.4z" fill="currentColor"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const NO_SIGN = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m6 6 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const MOON ='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9Z"/></svg>';
const GLOBE = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 12h18M12 3c2.6 2.7 3.9 5.7 3.9 9s-1.3 6.3-3.9 9c-2.6-2.7-3.9-5.7-3.9-9S9.4 5.7 12 3Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';


const KEEP = (h) => `<span class="keep"><label class="check"><input type="checkbox" class="remember"> ${h.keep}</label><button type="button" class="info-tip" aria-label="${esc(h.keepAria)}" aria-describedby="keepTip" aria-expanded="false">!</button><span class="tip" id="keepTip" role="tooltip">${h.keepTip}</span></span>`;

function formatTool(h, app, mode) {
  const indent = mode === 'beautify' ? `
        <label class="field">${h.indent}
          <select id="indent">
            <option value="2">${h.spaces2}</option>
            <option value="4">${h.spaces4}</option>
            <option value="tab">${h.tab}</option>
          </select>
        </label>` : '';
  return `
  <section class="view" aria-label="${esc(mode === 'beautify' ? h.formatAria : h.minifyAria)}">
    <div class="toolbar">
      <div class="group">${indent}
        <label class="check"><input type="checkbox" id="sortKeys"> ${h.sortKeys}</label>
        ${KEEP(h)}
      </div>
      <div class="group">
        <button type="button" class="btn ghost" id="sampleBtn">${h.sample}</button>${mode === 'beautify' ? `
        <button type="button" class="btn ghost" id="brokenBtn">${h.broken}</button>` : ''}
        <label class="btn ghost file-btn">${h.openFile}<input type="file" id="fileInput"></label>
        <button type="button" class="btn ghost" id="clearBtn">${h.clear}</button>
      </div>
    </div>

    <div class="panes">
      <div class="pane">
        <div class="pane-head"><span>${h.input}</span><span class="meta" id="inMeta"></span></div>
        <div class="editor">
          <div class="gutter" id="inGutter" aria-hidden="true">1</div>
          <div class="err-line" id="errLine" hidden></div>
          <textarea id="input" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" aria-label="${esc(h.inputAria)}" placeholder="${esc(h.placeholder)}"></textarea>
        </div>
      </div>
      <div class="pane">
        <div class="pane-head">
          <span>${mode === 'beautify' ? h.beautified : h.minified}</span>
          <span class="pane-actions">${mode === 'beautify' ? `
            <button type="button" class="btn small ghost" id="foldAllBtn" disabled>${h.collapseAll}</button>
            <button type="button" class="btn small ghost" id="unfoldAllBtn" disabled>${h.expandAll}</button>` : ''}
            <button type="button" class="btn small" id="copyBtn" disabled>${h.copy}</button>
            <button type="button" class="btn small ghost" id="downloadBtn" disabled>${h.download}</button>
          </span>
        </div>
        <div class="editor out">
          <div class="gutter" id="outGutter" aria-hidden="true"></div>
          <pre id="output" tabindex="0" aria-label="${esc(h.resultAria)}" aria-live="polite"></pre>
        </div>
      </div>
    </div>
    <div class="status" id="status" role="status"><span class="dot"></span><span id="statusText">${app.start}</span></div>
  </section>`;
}

function compareTool(h, app) {
  return `
  <section class="view" aria-label="${esc(h.compareAria)}">
    <div class="toolbar">
      <div class="group">
        <label class="check"><input type="checkbox" id="onlyDiffs"> ${h.onlyDiffs}</label>
        ${KEEP(h)}
      </div>
      <div class="group">
        <button type="button" class="btn ghost" id="cmpSampleBtn">${h.sample}</button>
        <button type="button" class="btn ghost" id="swapBtn">${h.swap}</button>
        <button type="button" class="btn ghost" id="cmpClearBtn">${h.clear}</button>
      </div>
    </div>
    <div class="panes">
      <div class="pane">
        <div class="pane-head"><span>${app.original}</span><span class="meta" id="leftMeta"></span></div>
        <div class="editor short"><div class="gutter" id="leftGutter" aria-hidden="true">1</div><textarea id="left" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" aria-label="${esc(h.originalAria)}" placeholder="${esc(h.leftPlaceholder)}"></textarea></div>
      </div>
      <div class="pane">
        <div class="pane-head"><span>${app.changed}</span><span class="meta" id="rightMeta"></span></div>
        <div class="editor short"><div class="gutter" id="rightGutter" aria-hidden="true">1</div><textarea id="right" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" aria-label="${esc(h.changedAria)}" placeholder="${esc(h.rightPlaceholder)}"></textarea></div>
      </div>
    </div>
    <div class="diff-summary" id="diffSummary" role="status"></div>
    <div class="diff" id="diff"></div>
    <ol class="change-list" id="changeList"></ol>
  </section>`;
}

// Commands are code, so they are the same in every language; the label is shown as a tooltip.
const EDIT_EXAMPLES = [
  ['exSet', 'items[*].color = "Black"'],
  ['exAdd', 'items[*].inStock = true'],
  ['exFilter', 'items[?qty > 1].discount = 10'],
  ['exAppend', 'items[] = {"sku": "CB-001", "name": "USB cable", "qty": 1}'],
  ['exDelete', 'delete items[*].price'],
  ['exRename', 'rename items[*].qty to quantity'],
  ['exFind', '..name'],
  ['exDeepSet', '..name = "Green"'],
];

function editTool(h, app) {
  return `
  <section class="view" aria-label="${esc(h.editAria)}">
    <div class="toolbar">
      <div class="group">
        ${KEEP(h)}
      </div>
      <div class="group">
        <button type="button" class="btn ghost" id="sampleBtn">${h.sample}</button>
        <label class="btn ghost file-btn">${h.openFile}<input type="file" id="fileInput"></label>
        <button type="button" class="btn ghost" id="beautifyBtn">${h.beautify}</button>
        <button type="button" class="btn ghost" id="minifyBtn">${h.minify}</button>
        <button type="button" class="btn ghost" id="clearBtn">${h.clear}</button>
      </div>
    </div>

    <div class="cmdbar">
      <label class="cmd-label" for="cmd">${h.command}</label>
      <div class="cmd-row">
        <input type="text" id="cmd" spellcheck="false" autocomplete="off" autocapitalize="off" enterkeyhint="go" placeholder="${esc(h.cmdPlaceholder)}">
        <button type="button" class="btn" id="applyBtn">${h.apply}</button>
      </div>
      <div class="cmd-hint" id="cmdHint" aria-live="polite"></div>
      <ol class="change-list match-list" id="matchList"></ol>
      <div class="cmd-examples"><span>${h.examples}</span>
${EDIT_EXAMPLES.map(([k, c]) => `        <button type="button" class="cmd-ex" data-cmd="${esc(c)}" title="${esc(h[k])}">${esc(c)}</button>`).join('\n')}
      </div>
    </div>

    <div class="pane edit-pane">
      <div class="pane-head">
        <span>${h.input} <span class="meta" id="inMeta"></span></span>
        <span class="pane-actions">
          <button type="button" class="btn small" id="copyBtn" disabled>${h.copy}</button>
          <button type="button" class="btn small ghost" id="downloadBtn" disabled>${h.download}</button>
        </span>
      </div>
      <div class="editor">
        <div class="gutter" id="inGutter" aria-hidden="true">1</div>
        <div class="err-line" id="errLine" hidden></div>
        <div class="marks" id="marks" aria-hidden="true"></div>
        <div class="hit-line" id="hitLine" hidden></div>
        <textarea id="input" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" aria-label="${esc(h.inputAria)}" placeholder="${esc(h.placeholder)}"></textarea>
      </div>
    </div>
    <div class="status" id="status" role="status"><span class="dot"></span><span id="statusText">${app.edit.start}</span></div>
  </section>`;
}

// The token is never stored (no "Keep" option), and the toolbar says so.
function jwtTool(h, app) {
  return `
  <section class="view" aria-label="${esc(h.jwtAria)}">
    <div class="toolbar">
      <div class="group">
        <p class="toolbar-note">${LOCK}${h.notStored}</p>
      </div>
      <div class="group">
        <button type="button" class="btn ghost" id="jwtSampleBtn">${h.sample}</button>
        <button type="button" class="btn ghost" id="jwtClearBtn">${h.clear}</button>
      </div>
    </div>
    <div class="panes jwt-panes">
      <div class="pane">
        <div class="pane-head"><span>${h.token}</span></div>
        <div class="editor short"><textarea id="token" class="wrap" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="${esc(h.tokenAria)}" placeholder="${esc(h.tokenPlaceholder)}"></textarea></div>
        <div class="status" id="status" role="status"><span class="dot"></span><span id="statusText">${app.jwt.start}</span></div>
      </div>
      <div class="pane">
        <div class="pane-head"><span>${h.decoded}</span></div>
        <div class="jwt-out" id="jwtOut" aria-live="polite"></div>
      </div>
    </div>
  </section>`;
}

// JSON -> CSV or CSV -> JSON. The direction, delimiter and labels are set by app.js; the "auto" delimiter
// is only offered when reading CSV.
function csvTool(h, app) {
  return `
  <section class="view" aria-label="${esc(h.csvAria)}">
    <div class="toolbar">
      <div class="group">
        <div class="seg" role="radiogroup" aria-label="${esc(h.direction)}">
          <button type="button" class="seg-btn" id="toCsvBtn" role="radio" aria-checked="true">${h.toCsv}</button>
          <button type="button" class="seg-btn" id="toJsonBtn" role="radio" aria-checked="false">${h.toJson}</button>
        </div>
        <label class="field">${h.delimiter}
          <select id="delim">
            <option value="auto">${h.delimAuto}</option>
            <option value=",">${h.delimComma}</option>
            <option value=";">${h.delimSemicolon}</option>
            <option value="tab">${h.delimTab}</option>
            <option value="|">${h.delimPipe}</option>
          </select>
        </label>
        <label class="check" id="typesWrap" hidden><input type="checkbox" id="csvTypes" checked> ${h.csvTypes}</label>
        ${KEEP(h)}
      </div>
      <div class="group">
        <button type="button" class="btn ghost" id="sampleBtn">${h.sample}</button>
        <label class="btn ghost file-btn">${h.openFile}<input type="file" id="fileInput" accept=".json,.csv,.tsv,.txt,application/json,text/csv"></label>
        <button type="button" class="btn ghost" id="clearBtn">${h.clear}</button>
      </div>
    </div>

    <div class="panes">
      <div class="pane">
        <div class="pane-head"><span id="inLabel">JSON</span><span class="meta" id="inMeta"></span></div>
        <div class="editor">
          <div class="gutter" id="inGutter" aria-hidden="true">1</div>
          <div class="err-line" id="errLine" hidden></div>
          <textarea id="input" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" aria-label="${esc(h.inputAria)}" placeholder="${esc(h.csvJsonPlaceholder)}" data-ph-json="${esc(h.csvJsonPlaceholder)}" data-ph-csv="${esc(h.csvCsvPlaceholder)}"></textarea>
        </div>
      </div>
      <div class="pane">
        <div class="pane-head">
          <span id="outLabel">CSV</span>
          <span class="pane-actions">
            <button type="button" class="btn small" id="copyBtn" disabled>${h.copy}</button>
            <button type="button" class="btn small ghost" id="downloadBtn" disabled>${h.download}</button>
          </span>
        </div>
        <div class="editor out">
          <div class="gutter" id="outGutter" aria-hidden="true"></div>
          <pre id="output" tabindex="0" aria-label="${esc(h.resultAria)}" aria-live="polite"></pre>
        </div>
      </div>
    </div>
    <div class="status" id="status" role="status"><span class="dot"></span><span id="statusText">${app.csv.start}</span></div>
  </section>`;
}

// JSON -> YAML or YAML -> JSON. The direction and labels are set by app.js. js-yaml is loaded on this page only.
function yamlTool(h, app) {
  return `
  <section class="view" aria-label="${esc(h.yamlAria)}">
    <div class="toolbar">
      <div class="group">
        <div class="seg" role="radiogroup" aria-label="${esc(h.direction)}">
          <button type="button" class="seg-btn" id="toYamlBtn" role="radio" aria-checked="true">${h.toYaml}</button>
          <button type="button" class="seg-btn" id="toJsonBtn" role="radio" aria-checked="false">${h.yamlToJson}</button>
        </div>
        <label class="field">${h.indent}
          <select id="indent">
            <option value="2">${h.spaces2}</option>
            <option value="4">${h.spaces4}</option>
          </select>
        </label>
        ${KEEP(h)}
      </div>
      <div class="group">
        <button type="button" class="btn ghost" id="sampleBtn">${h.sample}</button>
        <label class="btn ghost file-btn">${h.openFile}<input type="file" id="fileInput" accept=".json,.yaml,.yml,.txt,application/json,application/yaml,text/yaml"></label>
        <button type="button" class="btn ghost" id="clearBtn">${h.clear}</button>
      </div>
    </div>

    <div class="panes">
      <div class="pane">
        <div class="pane-head"><span id="inLabel">JSON</span><span class="meta" id="inMeta"></span></div>
        <div class="editor">
          <div class="gutter" id="inGutter" aria-hidden="true">1</div>
          <div class="err-line" id="errLine" hidden></div>
          <textarea id="input" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" aria-label="${esc(h.inputAria)}" placeholder="${esc(h.yamlJsonPlaceholder)}" data-ph-json="${esc(h.yamlJsonPlaceholder)}" data-ph-yaml="${esc(h.yamlYamlPlaceholder)}"></textarea>
        </div>
      </div>
      <div class="pane">
        <div class="pane-head">
          <span id="outLabel">YAML</span>
          <span class="pane-actions">
            <button type="button" class="btn small" id="copyBtn" disabled>${h.copy}</button>
            <button type="button" class="btn small ghost" id="downloadBtn" disabled>${h.download}</button>
          </span>
        </div>
        <div class="editor out">
          <div class="gutter" id="outGutter" aria-hidden="true"></div>
          <pre id="output" tabindex="0" aria-label="${esc(h.resultAria)}" aria-live="polite"></pre>
        </div>
      </div>
    </div>
    <div class="status" id="status" role="status"><span class="dot"></span><span id="statusText">${app.yaml.start}</span></div>
  </section>`;
}

// Each tool page lists the other tools, so visitors (and search engines) find them.
const TOOL_CARDS = [['compare', ''], ['formatter', 'json-beautifier/'], ['minifier', 'json-minifier/'], ['editor', 'json-editor/'], ['csv', 'json-to-csv/'], ['yaml', 'json-to-yaml/'], ['jwt', 'jwt-decoder/']];

// Tool pages: each section of text under the tool starts closed, so the tool stays the focus. Search engines
// still read closed sections. The sections are grouped under one heading (`title`), and their own headings
// become h3. A section that is already a list of questions (<details>) is left as it is.
function collapseSections(html, title) {
  let grouped = false;
  return html.split(/(?=^<h2[\s>])/m).map((part) => {
    const m = /^<h2([^>]*)>([\s\S]*?)<\/h2>\s*([\s\S]*)$/.exec(part);
    if (!m || m[3].startsWith('<details')) { grouped = false; return part; }
    const head = grouped ? '' : `<h2>${title}</h2>\n`;
    grouped = true;
    return `${head}<details class="section"><summary><h3${m[1]}>${m[2]}</h3></summary>\n${m[3].trimEnd()}\n</details>\n\n`;
  }).join('').trim();
}

// About how wide a tool name is, in ems of the menu's bold font: CJK characters are full width,
// capitals and Cyrillic are wider than other letters, and i, l, j, t, f, r are narrow.
function menuWidth(text) {
  let w = 0;
  for (const c of text) {
    if (/[\u3000-\u9fff\uac00-\ud7af]/.test(c)) w += 0.97;
    else if (/[A-Z]/.test(c)) w += 0.68;
    else if (/[\u0400-\u04ff]/.test(c)) w += c === c.toUpperCase() ? 0.72 : 0.6;
    else if (/[mwMW]/.test(c)) w += 0.85;
    else if (/[iljtfr]/.test(c)) w += 0.36;
    else w += 0.56;
  }
  return w;
}

// One page in one language. `strings` is the language file, `content` the parsed content file.
export function renderPage({ lang, page, strings, content }) {
  const h = strings.html, app = strings.app, { meta } = content;
  const here = lang.dir + page.path;                    // this page's path on the site
  const to = (p) => rel(here, lang.dir + p);            // link to another page in the same language
  const root = rel(here, '') === './' ? '' : rel(here, ''); // site root, for style.css
  const canon = page.canonical ?? page.path;
  const url = SITE + lang.dir + canon;
  const title = meta.title;
  const body = content.body.replace(/href="@\/([^"]*)"/g, (m, p) => 'href="' + (to(p.replace(/#.*/, '')) + (p.includes('#') ? p.slice(p.indexOf('#')) : '')) + '"');

  const alternates = LANGS.map((l) => `<link rel="alternate" hreflang="${l.hreflang}" href="${SITE + l.dir + canon}">`)
    .concat(`<link rel="alternate" hreflang="x-default" href="${SITE + canon}">`).join('\n');

  // English pages send visitors who chose another language to that language's version of the page.
  const others = LANGS.filter((l) => l.code !== 'en').map((l) => l.code).join('|');
  const redirect = lang.code === 'en'
    ? `try{var l=localStorage.getItem('sj-lang');if(l&&/^(${others})$/.test(l))location.replace('${root}'+l+'/${page.path}'+(location.protocol==='file:'?'index.html':'')+location.search+location.hash)}catch(e){}`
    : '';

  // Social preview image (src/static/og/, made with tools/og-images.ps1): one per tool, a general one elsewhere.
  const ogImage = SITE + 'og/' + (page.tool || 'site') + '.png';
  const ogAlt = meta.appName || 'Secure JSON';

  // Structured data (schema.org), as one @graph per page.
  const org = { '@type': 'Organization', '@id': SITE + '#organization', name: 'Secure JSON', url: SITE, logo: SITE + 'icon-512.png' };
  const home = SITE + lang.dir;
  const graph = [];
  if (page.path === '' && page.canonical === undefined) {
    graph.push(org, {
      '@type': 'WebSite', '@id': home + '#website', name: 'Secure JSON', alternateName: 'Secure JSON - All JSON tools',
      url: home, inLanguage: lang.hreflang, publisher: { '@id': org['@id'] },
    }, {
      '@type': 'ItemList', name: h.toolsTitle, itemListElement: TOOL_CARDS.filter(([id]) => id !== 'compare').map(([id, p], i) => ({
        '@type': 'ListItem', position: i + 1, name: h.cards[id][0], url: home + p,
      })),
    });
  }
  if (page.tool) {
    graph.push({
      '@type': 'WebApplication', name: meta.appName, url, inLanguage: lang.hreflang, description: meta.description,
      applicationCategory: 'DeveloperApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript',
      isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      featureList: h.trust.map((x) => x.replace(/<[^>]*>/g, '')), image: ogImage, screenshot: ogImage,
      publisher: { '@type': 'Organization', name: org.name, url: org.url, logo: org.logo },
    });
  }
  const ld = graph.length ? { '@context': 'https://schema.org', '@graph': graph } : null;

  const langMenu = `<details class="lang-menu">
      <summary aria-label="${esc(h.language + ': ' + lang.name)}" title="${esc(h.language)}">${GLOBE}<span>${lang.code.toUpperCase()}</span></summary>
      <ul class="lang-list">
${LANGS.map((l) => `        <li><a href="${rel(here, l.dir + page.path)}" hreflang="${l.hreflang}" lang="${l.hreflang}" data-lang="${l.code}"${l.code === lang.code ? ' aria-current="true"' : ''}>${l.name}</a></li>`).join('\n')}
      </ul>
    </details>`;

  // Longer tool names get a smaller size, so the menu fits on one line on screens 1024px and wider.
  // menuWidth estimates the menu's width in ems; the size groups in style.css allow for it being
  // up to 7% short (checked in Chrome for every language).
  const mw = menuWidth([h.compare, h.edit, h.beautify, h.minify, h.csv, h.yaml, h.jwt].join(''));
  const modeSize = mw <= 16 ? '' : mw <= 20.5 ? ' mid' : mw <= 24 ? ' long' : mw <= 27 ? ' longer' : ' longest';
  const modes = [['', h.compare, 'compare'], ['json-editor/', h.edit, 'editor'], ['json-beautifier/', h.beautify, 'formatter'], ['json-minifier/', h.minify, 'minifier'], ['json-to-csv/', h.csv, 'csv'], ['json-to-yaml/', h.yaml, 'yaml'], ['jwt-decoder/', h.jwt, 'jwt']]
    .map(([p, label, id]) => `<a href="${to(p)}"${id === page.id ? ' aria-current="page"' : ''}>${label}</a>`).join('\n    ');

  let main;
  if (page.tool) {
    main = `<main id="tool" class="wrap">
  <div class="eyebrows">
    <p class="eyebrow">${LOCK}${h.eyebrow}</p>
    <p class="eyebrow">${NO_SIGN}${h.noAds}</p>
    <a class="eyebrow eyebrow-link" href="${to('about/')}#privacy">${h.howItWorks}</a>
  </div>
  <nav class="modes${modeSize}" aria-label="${esc(h.toolsAria)}">
    ${modes}
  </nav>
  <h1 class="lede">${meta.h1}</h1>
${page.tool === 'compare' ? compareTool(h, app) : page.tool === 'edit' ? editTool(h, app) : page.tool === 'jwt' ? jwtTool(h, app) : page.tool === 'csv' ? csvTool(h, app) : page.tool === 'yaml' ? yamlTool(h, app) : formatTool(h, app, page.tool)}
</main>
${page.tool ? `
<section class="wrap tool-cards" aria-labelledby="allTools">
  <h2 id="allTools">${h.toolsTitle}</h2>
  <ul>
${TOOL_CARDS.filter(([id]) => id !== page.id).map(([id, p]) => `    <li><a href="${to(p)}"><strong>${h.cards[id][0]}</strong><span>${h.cards[id][1]}</span></a></li>`).join('\n')}
  </ul>
</section>
` : ''}
<article class="prose wrap">
${collapseSections(body.trim(), meta.using)}
</article>`;
  } else {
    main = `<main class="prose wrap page">
${body.trim()}
</main>`;
  }

  return `<!DOCTYPE html>
<html lang="${lang.hreflang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(meta.description)}">
<link rel="canonical" href="${url}">
${alternates}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(meta.description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="Secure JSON">
<meta property="og:locale" content="${lang.og}">
<meta property="og:image" content="${ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(ogAlt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(meta.description)}">
<meta name="twitter:image" content="${ogImage}">
<meta name="theme-color" content="#F2F4F1">
<link rel="icon" href="${ICON}">
<link rel="apple-touch-icon" href="${root}apple-touch-icon.png">
<link rel="preload" href="${root}fonts/schibsted-grotesk-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${root}fonts/fragment-mono-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}style.css">
<script>${redirect}try{var t=localStorage.getItem('sj-theme');if(t)document.documentElement.dataset.theme=t;}catch(e){}</script>
${ld ? `<script type="application/ld+json">\n${JSON.stringify(ld)}\n</script>\n` : ''}</head>
<body${page.tool ? ` data-tool="${page.tool}"` : ''}>
${page.tool ? `<a class="skip" href="#tool">${h.skip}</a>\n` : ''}
<header class="site-head wrap">
  <div class="brand-row">
    <a class="brand" href="${to('')}" aria-label="${esc(h.homeAria)}"><span class="brand-mark" aria-hidden="true">${SHIELD}</span><span class="brand-name">Secure <span class="brand-json">JSON</span></span></a>
    <p class="tagline">${h.tagline}</p>
  </div>
  <nav class="site-nav" aria-label="${esc(h.siteAria)}">
    <a href="${to('')}">${h.home}</a>
    <a href="${to('about/')}">${h.about}</a>
    ${langMenu}
    <button type="button" class="theme-btn" id="themeBtn" aria-label="${esc(h.themeAria)}">
      ${MOON}
    </button>
  </nav>
</header>

${main}
<footer class="site-foot wrap">
  <p>${h.copyright}</p>
  <nav aria-label="${esc(h.footerAria)}"><a href="${to('json-beautifier/')}">${h.fFormatter}</a><a href="${to('json-minifier/')}">${h.fMinifier}</a><a href="${to('')}">${h.fCompare}</a><a href="${to('json-editor/')}">${h.fEditor}</a><a href="${to('json-to-csv/')}">${h.fCsv}</a><a href="${to('json-to-yaml/')}">${h.fYaml}</a><a href="${to('jwt-decoder/')}">${h.fJwt}</a><a href="${to('about/')}">${h.about}</a><a href="${to('about/')}#contact">${h.fContact}</a><a href="${to('privacy/')}">${h.fPrivacy}</a></nav>
</footer>

${page.tool === 'yaml' ? `<script src="${rel(here, '') === './' ? '' : rel(here, '')}js-yaml.js"></script>\n` : ''}<script src="${rel(here, lang.dir) === './' ? '' : rel(here, lang.dir)}app.js"></script>
</body>
</html>
`;
}
