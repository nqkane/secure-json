/*! Secure JSON | Copyright (c) 2026 Secure JSON, https://securejson.com
 * Licensed under the PolyForm Noncommercial License 1.0.0 (https://polyformproject.org/licenses/noncommercial/1.0.0).
 * Commercial use requires written permission: contact@securejson.com */
/* All processing happens locally in the browser.
 * Each tool page sets <body data-tool="beautify|minify|compare|edit|jwt|csv">; this script wires up that tool. */
(() => {
  'use strict';

  /* ---------- language ----------
   * The build puts this language's messages (src/i18n/<lang>.mjs, "app") in place of the marker below. */
  const LANG = document.documentElement.lang || 'en';
  const N = (n) => n.toLocaleString(LANG);
  const PR = new Intl.PluralRules(LANG);
  const plural = (n, forms) => (forms[PR.select(n)] ?? forms.other).replace('#', N(n));
  const S = /*@STRINGS*/{}/*@END*/;
  // t('v.comment'), t('lineCol', { line: 3, col: 7 }): a message with its {placeholders} filled in.
  const t = (key, vars) => {
    const v = key.split('.').reduce((o, k) => (o ? o[k] : undefined), S);
    if (typeof v === 'function') return v(vars || {});
    if (typeof v !== 'string') return key;
    return vars ? v.replace(/\{(\w+)\}/g, (m, k) => (!(k in vars) ? m : typeof vars[k] === 'number' ? N(vars[k]) : String(vars[k]))) : v;
  };

  /* ---------- official-site and framing checks ----------
   * Both run entirely in the browser and send nothing anywhere.
   * 1. A copy of the site hosted on another domain shows a notice pointing to the original.
   * 2. If another site embeds a page in an iframe (to put its own ads around it, or to trick clicks),
   *    the tools are hidden and replaced by a link to open Secure JSON directly. The _headers file
   *    blocks this at the server too; this is the fallback for hosts that ignore it. */
  const OFFICIAL_HOST = 'securejson.com';
  const OFFICIAL_URL = 'https://' + OFFICIAL_HOST + '/';
  const host = location.hostname.toLowerCase();
  const isOfficial = host === OFFICIAL_HOST || host === 'www.' + OFFICIAL_HOST;
  const isLocal = location.protocol === 'file:' || host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  // `rest` contains {link}, where the link to the official site goes.
  function notice(cls, strong, rest, linkText, target) {
    const bar = document.createElement('div');
    bar.className = cls;
    bar.setAttribute('role', 'alert');
    const b = document.createElement('strong');
    b.textContent = strong;
    const a = document.createElement('a');
    a.href = OFFICIAL_URL; a.textContent = linkText;
    if (target) { a.target = target; a.rel = 'noopener'; }
    const [before, after = ''] = rest.split('{link}');
    bar.append(b, ' ' + before, a, after);
    document.body.prepend(bar);
  }
  let framedCrossOrigin = false;
  if (window.top !== window.self) {
    try { void window.top.location.href; } catch (e) { framedCrossOrigin = true; }
  }
  if (framedCrossOrigin) {
    document.documentElement.classList.add('framed');
    notice('frame-notice', t('frameStrong'), t('frameRest'), 'securejson.com', '_blank');
  } else if (!isOfficial && !isLocal) {
    notice('copy-notice', t('copyStrong'), t('copyRest'), 'securejson.com');
  }

  /* ---------- fonts ----------
   * Each font is split by character range, and a browser downloads a range only when it shows a character
   * from it. Fetch every range now, so no later request depends on what someone pastes. */
  try { ['400 1em "Fragment Mono"', '400 1em "Schibsted Grotesk"'].forEach((f) => document.fonts.load(f, 'AĀѠ')); } catch (e) { /* no font loading API */ }

  // The site language (one of `codes`) for the browser's preferred languages, best first, such as
  // ['de-CH', 'en']: the first one the site has, matched by its main part (pt-BR -> pt, zh-TW -> zh).
  function pickLanguage(prefs, codes) {
    for (const p of prefs) {
      const base = String(p || '').toLowerCase().split('-')[0];
      if (codes.includes(base)) return base;
    }
    return null;
  }

  /* ---------- small helpers ---------- */
  const $ = (id) => document.getElementById(id);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable or full */ } },
  };
  // The JSON people paste ("drafts") is kept in sessionStorage, so reloading the page doesn't lose it. Each
  // tool has its own draft, and every tool starts empty when the visitor opens it: only a reload of the same
  // page brings the draft back. Only when the visitor ticks "Keep my JSON after closing the tab" is it also
  // saved to localStorage, on their own device, and then each tool shows its own kept JSON. It is never sent
  // anywhere.
  const DRAFT_KEYS = ['sj-beautify', 'sj-minify', 'sj-edit', 'sj-csvjson', 'sj-csv', 'sj-yamljson', 'sj-yaml', 'sj-left', 'sj-right'];
  const keepDrafts = () => store.get('sj-remember') === '1';
  try {
    // Keys from the time the tools shared one input: never read again, so remove them.
    ['sj-input', 'sj-carry', 'sj-src'].forEach((k) => { sessionStorage.removeItem(k); localStorage.removeItem(k); });
    const nav = ((performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {}).type;
    if (!keepDrafts() && nav !== 'reload') DRAFT_KEYS.forEach((k) => sessionStorage.removeItem(k));
  } catch (e) { /* storage unavailable */ }
  const drafts = {
    get(k) {
      try { return (keepDrafts() ? localStorage.getItem(k) : null) || sessionStorage.getItem(k); } catch (e) { return null; }
    },
    set(k, v) {
      try { sessionStorage.setItem(k, v); if (keepDrafts()) localStorage.setItem(k, v); } catch (e) { /* storage unavailable or full */ }
    },
    setKeep(on) {
      store.set('sj-remember', on ? '1' : '');
      try {
        DRAFT_KEYS.forEach((k) => {
          if (!on) { localStorage.removeItem(k); return; }
          const v = sessionStorage.getItem(k);
          if (v !== null) localStorage.setItem(k, v);
        });
      } catch (e) { /* storage unavailable */ }
    },
  };
  // A key that belongs to an input method (Chinese, Japanese, Korean...), such as the Enter that confirms a
  // conversion. Safari doesn't set isComposing on that Enter, only keyCode 229.
  const composing = (e) => e.isComposing || e.keyCode === 229;
  const esc = (s) => s.replace(/[&<>"]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'));
  // A JSON number kept as its exact text (see exactValue), so large or precise numbers are never rounded.
  function JNum(raw) { this.raw = raw; }
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof JNum);
  const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : v instanceof JNum ? 'number' : typeof v);
  // validate() accepts a leading byte order mark, JSON.parse() does not, so strip it first.
  const parseJSON = (t) => JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t);
  // Characters that look like spaces (or nothing) but are not JSON whitespace.
  const INVISIBLE = /[\u00a0\u2007\u202f\u3000\u200b\u200c\u200d\u2060\ufeff]/;
  const SMART_D = '\u201c\u201d\u201e', SMART_S = '\u2018\u2019';

  function byteLength(str) {
    let n = 0;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c < 0x80) n += 1;
      else if (c < 0x800) n += 2;
      else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; }
      else n += 3;
    }
    return n;
  }
  function fmtBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  }
  function countLines(s) {
    if (!s) return 1;
    let n = 1, i = -1;
    while ((i = s.indexOf('\n', i + 1)) !== -1) n++;
    return n;
  }
  function lineCol(text, pos) {
    let line = 1, last = -1, i = -1;
    while ((i = text.indexOf('\n', i + 1)) !== -1 && i < pos) { line++; last = i; }
    return { line, col: pos - last };
  }
  function debounce(fn, getDelay) {
    let t;
    return () => { clearTimeout(t); t = setTimeout(fn, getDelay()); };
  }
  let toastTimer;
  function toast(msg) {
    let el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 1600);
  }

  /* ---------- validator with precise, human error messages ----------
   * Throws { jsonError, msg, pos, code }. `code` selects the help shown in GUIDES below. */
  function validate(s) {
    let i = 0;
    const n = s.length;
    // `key` names the message in the language file (app.v.*), `vars` fills in its placeholders.
    const fail = (key, at = i, code = 'unexpectedChar', vars) => {
      const ch = s[at];
      let msg;
      if (ch && INVISIBLE.test(ch)) {
        msg = t('v.invisible', { cp: ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') });
        code = 'invisible';
      } else if (ch && (SMART_D + SMART_S).includes(ch)) {
        msg = t('v.smartQuote', { ch }); code = 'smartQuote';
      } else if (ch === '#') {
        msg = t('v.comment'); code = 'comment';
      } else msg = t('v.' + key, vars);
      throw { jsonError: true, msg, pos: Math.min(at, n), code };
    };
    const ws = () => {
      while (i < n) {
        const c = s.charCodeAt(i);
        if (c === 32 || c === 10 || c === 13 || c === 9) i++; else break;
      }
    };
    const NUM = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;

    function str() {
      const start = i; i++;
      while (i < n) {
        const c = s.charCodeAt(i);
        if (c === 34) { i++; return; }
        if (c === 92) {
          const e = s[i + 1];
          if (e !== undefined && '"\\/bfnrt'.indexOf(e) !== -1) i += 2;
          else if (e === 'u') {
            if (!/^[0-9a-fA-F]{4}$/.test(s.substr(i + 2, 4))) fail('badU', i, 'badEscape');
            i += 6;
          } else if (e === undefined) fail('unterminated', start, 'unterminated');
          else fail('badEscape', i, 'badEscape', { e });
          continue;
        }
        if (c < 32) {
          if (c === 10 || c === 13) fail('newline', i, 'newlineInString');
          fail('control', i, 'controlChar');
        }
        i++;
      }
      fail('unterminated', start, 'unterminated');
    }
    function num() {
      NUM.lastIndex = i;
      const m = NUM.exec(s);
      if (!m) fail('badNumber', i, 'badNumber');
      i += m[0].length;
      const c = s[i];
      if (c >= '0' && c <= '9') fail('leadingZero', i - m[0].length, 'leadingZero');
      if (c === '.' || c === 'e' || c === 'E') fail('badNumber', i - m[0].length, 'badNumber');
    }
    function value() {
      ws();
      if (i >= n) fail('eofValue', i, 'eof');
      const c = s[i];
      if (c === '{') return obj();
      if (c === '[') return arr();
      if (c === '"') return str();
      if (c === '-' || (c >= '0' && c <= '9')) return num();
      if (s.startsWith('true', i)) { i += 4; return; }
      if (s.startsWith('false', i)) { i += 5; return; }
      if (s.startsWith('null', i)) { i += 4; return; }
      if (c === "'") fail('singleQuote', i, 'singleQuote');
      if (c === '/') fail('comment', i, 'comment');
      if (c === '+' || c === '.') fail('badNumber', i, 'badNumber');
      if (c === '}' || c === ']' || c === ',') fail('missingValue', i, 'missingValue', { c });
      const w = /^[A-Za-z_$][\w$]*/.exec(s.slice(i, i + 40));
      if (w) {
        if (/^(undefined|NaN|Infinity)$/.test(w[0])) fail('special', i, 'special', { w: w[0] });
        if (/^(True|False|TRUE|FALSE|None|NULL|Null)$/.test(w[0])) fail('pyLiteral', i, 'pyLiteral', { w: w[0] });
        fail('unquotedValue', i, 'unquotedValue', { w: w[0] });
      }
      fail('unexpectedChar', i, 'unexpectedChar', { c });
    }
    function obj() {
      i++; ws();
      if (s[i] === '}') { i++; return; }
      for (;;) {
        ws();
        if (s[i] !== '"') {
          if (i >= n) fail('eofObject', i, 'eof');
          if (s[i] === '}') fail('trailingCommaObj', i, 'trailingComma');
          if (s[i] === "'") fail('singleQuoteKey', i, 'singleQuote');
          if (s[i] === '/') fail('comment', i, 'comment');
          fail('unquotedKey', i, 'unquotedKey');
        }
        str(); ws();
        if (s[i] !== ':') {
          if (i >= n) fail('eofColon', i, 'eof');
          fail('missingColon', i, 'missingColon');
        }
        i++;
        value(); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === '}') { i++; return; }
        if (s[i] === '/') fail('comment', i, 'comment');
        if (i >= n) fail('eofObject', i, 'eof');
        fail('missingCommaObj', i, 'missingComma');
      }
    }
    function arr() {
      i++; ws();
      if (s[i] === ']') { i++; return; }
      for (;;) {
        ws();
        if (s[i] === ']') fail('trailingCommaArr', i, 'trailingComma');
        value(); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ']') { i++; return; }
        if (s[i] === '/') fail('comment', i, 'comment');
        if (i >= n) fail('eofArray', i, 'eof');
        fail('missingCommaArr', i, 'missingComma');
      }
    }

    if (s.charCodeAt(0) === 0xfeff) i = 1; // BOM
    value(); ws();
    if (i < n) fail('extraContent', i, 'extraContent');
  }

  /* ---------- auto fix ----------
   * A forgiving parser that reads "almost JSON" (JavaScript object literals, Python dicts, JSONC,
   * JSON Lines, truncated text) and writes strict JSON, keeping the original layout where it can.
   * Returns { text, fixes: { kind: count } } only when the result is valid JSON; otherwise null.
   * It refuses (returns null) whenever a fix would be a guess, such as an unterminated string. */
  const FAIL = {};
  function repair(src) {
    const fixes = {};
    const note = (k) => { fixes[k] = (fixes[k] || 0) + 1; };
    let s = src.charCodeAt(0) === 0xfeff ? src.slice(1) : src;

    // JavaScript around the JSON: `const data = {...};`, `module.exports = [...]`, JSONP `cb({...})`.
    const assign = /^\s*(?:export\s+default\s+|module\.exports\s*=\s*|(?:export\s+)?(?:const|let|var)\s+[\w$]+\s*(?::[^=]+)?=\s*|[\w$.]+\s*=\s*)(?=[{[])/.exec(s);
    const jsonp = !assign && /^\s*[\w$.]+\s*\(\s*(?=[{[])/.exec(s);
    if (assign) { s = s.slice(assign[0].length).replace(/;\s*$/, ''); note('wrapper'); }
    else if (jsonp && /\)\s*;?\s*$/.test(s)) { s = s.slice(jsonp[0].length).replace(/\)\s*;?\s*$/, ''); note('wrapper'); }

    const n = s.length;
    let i = 0;
    const out = [];
    const isQuote = (c) => c === '"' || c === "'" || c === '`' || SMART_D.includes(c) || SMART_S.includes(c);
    const trimOut = () => { while (out.length && (out[out.length - 1] === ' ' || out[out.length - 1] === '\t')) out.pop(); };

    function ws() {
      while (i < n) {
        const c = s[i];
        if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { out.push(c); i++; }
        else if (INVISIBLE.test(c)) { if (/[\u00a0\u2007\u202f\u3000]/.test(c)) out.push(' '); i++; note('invisible'); }
        else if ((c === '/' && s[i + 1] === '/') || c === '#') {
          trimOut();
          const ownLine = !out.length || out[out.length - 1] === '\n';
          while (i < n && s[i] !== '\n' && s[i] !== '\r') i++;
          if (ownLine) { if (s[i] === '\r') i++; if (s[i] === '\n') i++; }
          note('comment');
        } else if (c === '/' && s[i + 1] === '*') {
          const e = s.indexOf('*/', i + 2);
          i = e < 0 ? n : e + 2;
          note('comment');
        } else break;
      }
    }
    // Is the quote just before index j the end of a string? True when what follows is structure.
    // This lets `"say "hi" now"` keep its inner quotes and `'it's'` keep its apostrophe.
    function endsString(j) {
      while (j < n && (s[j] === ' ' || s[j] === '\t')) j++;
      return j >= n || ',:}]\n\r"/#'.includes(s[j]);
    }
    function str(isKey) {
      const q = s[i];
      let closers = q;
      if (q === "'" || q === '`') note('singleQuote');
      else if (SMART_D.includes(q)) { closers = SMART_D; note('smartQuote'); }
      else if (SMART_S.includes(q)) { closers = SMART_S; note('smartQuote'); }
      i++; out.push('"');
      while (i < n) {
        const c = s[i];
        if (closers.includes(c) && (isKey || endsString(i + 1))) { i++; out.push('"'); return; }
        if (c === '\\') {
          const e = s[i + 1];
          if (e !== undefined && '"\\/bfnrt'.includes(e)) { out.push('\\' + e); i += 2; }
          else if (e === 'u' && /^[0-9a-fA-F]{4}$/.test(s.substr(i + 2, 4))) { out.push(s.substr(i, 6)); i += 6; }
          else if (e === "'" || e === '`') { out.push(e); i += 2; note('escape'); }
          else { out.push('\\\\'); i++; note('escape'); } // lone backslash, e.g. a Windows path
          continue;
        }
        if (c === '"') { out.push('\\"'); i++; if (q === '"') note('innerQuote'); continue; }
        const code = c.charCodeAt(0);
        if (code < 32) {
          out.push(c === '\n' ? '\\n' : c === '\r' ? '\\r' : c === '\t' ? '\\t' : '\\u' + code.toString(16).padStart(4, '0'));
          i++; note('control'); continue;
        }
        out.push(c); i++;
      }
      throw FAIL; // never closed: guessing where it ends could silently swallow data
    }
    function num() {
      const m = /^[+-]?(?:Infinity|0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(s.slice(i, i + 400));
      if (!m) throw FAIL;
      i += m[0].length;
      if (/[\w$.]/.test(s[i] || '')) throw FAIL; // 10px, 1.2.3 …
      let t = m[0], sign = '';
      if (t[0] === '-' || t[0] === '+') { sign = t[0] === '-' ? '-' : ''; t = t.slice(1); }
      if (t === 'Infinity') { out.push('null'); note('special'); return; }
      let r;
      if (/^0[xX]/.test(t)) r = BigInt(t).toString();
      else {
        const k = t.search(/[eE]/);
        const mant = k < 0 ? t : t.slice(0, k), exp = k < 0 ? '' : t.slice(k);
        const dot = mant.indexOf('.');
        let ip = dot < 0 ? mant : mant.slice(0, dot);
        const fp = dot < 0 ? '' : mant.slice(dot + 1);
        ip = ip.replace(/^0+(?=\d)/, '') || '0';
        r = ip + (fp ? '.' + fp : '') + exp;
      }
      if (sign + r !== m[0]) note('number');
      out.push(sign + r);
    }
    const WORDS = {
      true: 'true', false: 'false', null: 'null',
      True: 'true', TRUE: 'true', False: 'false', FALSE: 'false', None: 'null', NULL: 'null', Null: 'null', nil: 'null',
      undefined: 'null', NaN: 'null', Infinity: 'null',
    };
    function value() {
      ws();
      if (i >= n) throw FAIL;
      const c = s[i];
      if (c === '{') return obj();
      if (c === '[') return arr();
      if (isQuote(c)) return str(false);
      if (c === '-' || c === '+' || c === '.' || (c >= '0' && c <= '9')) return num();
      const w = /^[A-Za-z_$][\w$.-]*/.exec(s.slice(i, i + 200));
      if (!w) throw FAIL;
      const word = w[0];
      if (Object.prototype.hasOwnProperty.call(WORDS, word)) {
        out.push(WORDS[word]);
        if (WORDS[word] !== word) note(/^(undefined|NaN|Infinity)$/.test(word) ? 'special' : 'literal');
      } else if (endsString(i + word.length)) {
        out.push(JSON.stringify(word)); note('unquotedValue'); // {"status": active}
      } else throw FAIL; // several unquoted words: too ambiguous
      i += word.length;
    }
    // Lists: each item is followed by a separator slot in `out` that is filled in later,
    // so missing commas can be added and trailing ones dropped without moving any text.
    function endList(slot) { if (slot >= 0 && out[slot] === ',') { out[slot] = ''; note('trailingComma'); } }
    function sep(slot) {
      i++;
      if (slot >= 0 && out[slot] === '') out[slot] = ','; else note('extraComma');
    }
    function obj() {
      out.push('{'); i++;
      let slot = -1;
      for (;;) {
        ws();
        if (i >= n) { endList(slot); out.push('}'); note('unclosed'); return; }
        const c = s[i];
        if (c === '}' || c === ']') { if (c === ']') note('bracket'); endList(slot); i++; out.push('}'); return; }
        if (c === ',') { sep(slot); continue; }
        if (slot >= 0 && out[slot] === '') { out[slot] = ','; note('missingComma'); }
        if (isQuote(c)) str(true);
        else {
          const k = /^[A-Za-z_$0-9][\w$-]*/.exec(s.slice(i, i + 200));
          if (!k) throw FAIL;
          out.push(JSON.stringify(k[0])); i += k[0].length; note('unquotedKey');
        }
        const colon = out.push('') - 1;
        ws();
        if (s[i] === ':') { out.push(':'); i++; }
        else if (s[i] === '=') { out.push(':'); i++; note('missingColon'); }
        else { out[colon] = ':'; note('missingColon'); }
        value();
        slot = out.push('') - 1;
      }
    }
    function arr() {
      out.push('['); i++;
      let slot = -1;
      for (;;) {
        ws();
        if (i >= n) { endList(slot); out.push(']'); note('unclosed'); return; }
        const c = s[i];
        if (c === ']' || c === '}') { if (c === '}') note('bracket'); endList(slot); i++; out.push(']'); return; }
        if (c === ',') { sep(slot); continue; }
        if (slot >= 0 && out[slot] === '') { out[slot] = ','; note('missingComma'); }
        value();
        slot = out.push('') - 1;
      }
    }

    try {
      ws();
      if (i >= n) return null;
      const first = out.length;
      value();
      let slot = out.push('') - 1, count = 1;
      for (;;) { // anything after the first value: stray brackets, or more values (JSON Lines)
        ws();
        if (i >= n) break;
        const c = s[i];
        if (c === '}' || c === ']') { i++; note('extraBracket'); continue; }
        if (c === ',') { i++; if (out[slot] === '') out[slot] = ','; continue; }
        if (out[slot] === '') out[slot] = ',';
        value();
        slot = out.push('') - 1; count++;
      }
      if (out[slot] === ',') out[slot] = '';
      if (count > 1) { out.splice(first, 0, '['); out.push(']'); note('multiple'); }
    } catch (e) {
      return null; // FAIL, or too deeply nested
    }
    const text = out.join('');
    if (!Object.keys(fixes).length) return null;
    try { validate(text); } catch (e) { return null; }
    return { text, fixes };
  }

  // One sentence listing every change, in the order of the language file's `fix` list:
  // "remove 2 comments, add 1 missing comma and close 1 unclosed bracket".
  // British English list style ("a, b and c"); every other language uses its own.
  const listFormat = (() => {
    try { return new Intl.ListFormat(LANG === 'en' ? 'en-GB' : LANG, { type: 'conjunction' }); } catch (e) { return null; }
  })();
  function fixSummary(fixes) {
    const parts = Object.keys(S.fix).filter((k) => fixes[k]).map((k) => t('fix.' + k, { n: fixes[k] }));
    return listFormat ? listFormat.format(parts) : parts.join(', ');
  }

  /* ---------- help for each kind of error: app.guides in the language file ---------- */
  const GUIDES = S.guides;
  function classify(text, err) {
    let first = 0;
    while (first < text.length && /[\s\ufeff]/.test(text[first])) first++;
    if (err.pos === first) {
      if (text[first] === '<') return 'html';
      if (/^(?:export\s|const\s|let\s|var\s|module\.exports|[\w$.]+\s*=\s*[{[]|[\w$.]+\s*\(\s*[{[])/.test(text.slice(first, first + 200))) return 'jsWrapper';
    }
    return err.code;
  }

  /* ---------- formatters (text based, so numbers are copied exactly) ---------- */
  function minify(s) {
    const out = [];
    let start = 0, inStr = false;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (inStr) {
        if (c === 92) i++;
        else if (c === 34) inStr = false;
      } else if (c === 34) inStr = true;
      else if (c === 32 || c === 10 || c === 13 || c === 9 || c === 0xfeff) {
        if (i > start) out.push(s.slice(start, i));
        start = i + 1;
      }
    }
    if (start < s.length) out.push(s.slice(start));
    return out.join('');
  }
  function beautify(text, unit) {
    const s = minify(text);
    const out = [];
    const n = s.length;
    let depth = 0, i = 0;
    const nl = () => '\n' + unit.repeat(depth);
    while (i < n) {
      const c = s[i];
      if (c === '"') {
        let j = i + 1;
        while (j < n) { const d = s.charCodeAt(j); if (d === 92) j += 2; else if (d === 34) break; else j++; }
        out.push(s.slice(i, j + 1)); i = j + 1;
      } else if (c === '{' || c === '[') {
        const close = c === '{' ? '}' : ']';
        if (s[i + 1] === close) { out.push(c + close); i += 2; }
        else { depth++; out.push(c + nl()); i++; }
      } else if (c === '}' || c === ']') { depth--; out.push(nl() + c); i++; }
      else if (c === ',') { out.push(',' + nl()); i++; }
      else if (c === ':') { out.push(': '); i++; }
      else {
        let j = i;
        while (j < n && '{}[],:"'.indexOf(s[j]) === -1) j++;
        out.push(s.slice(i, j)); i = j;
      }
    }
    return out.join('');
  }
  // Valid JSON text -> minified JSON text with every object's keys sorted. Works on the text (like the
  // formatters), so numbers and escapes are copied exactly and duplicate keys are kept, in their order.
  function sortJSON(text) {
    const tree = parseTree(text), src = tree.src;
    const byKey = (a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0); // Array sort is stable
    const emit = (nd) => (nd.t === 'v' ? src.slice(nd.p, nd.q)
      : nd.t === 'a' ? '[' + nd.e.map(emit).join(',') + ']'
      : '{' + nd.e.slice().sort(byKey).map((x) => src.slice(x.kp, x.kq) + ':' + emit(x.v)).join(',') + '}');
    return emit(tree.root);
  }

  /* ---------- syntax highlighting ---------- */
  const TOK = /"(?:[^"\\\n]|\\.)*"(?=\s*:)|"(?:[^"\\\n]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|[{}[\],:]/g;
  function highlight(text) {
    return text.replace(TOK, (t, off) => {
      const c = t[0];
      if (c === '"') {
        const isKey = /^\s*:/.test(text.slice(off + t.length, off + t.length + 8));
        return '<span class="' + (isKey ? 'k' : 's') + '">' + esc(t) + '</span>';
      }
      if (c === 't' || c === 'f') return '<span class="b">' + t + '</span>';
      if (c === 'n') return '<span class="z">null</span>';
      if (c === '-' || (c >= '0' && c <= '9')) return '<span class="n">' + t + '</span>';
      return '<span class="p">' + t + '</span>';
    });
  }
  // Beautified text with line numbers and a ▾ button on every line that opens an object or list.
  // The lines inside (and the closing line) sit in a .fold span that the button hides; a summary such as
  // "… 3 items ]," then shows on the opening line. Relies on beautify's layout: openers end a line, closers start one.
  function foldHtml(text) {
    const lines = text.split('\n');
    const opens = new Map(), ends = new Set(), stack = [];
    lines.forEach((l, i) => {
      const c = l.trimStart()[0];
      if (c === '}' || c === ']') { const o = stack.pop(); if (o !== undefined) { opens.get(o).end = i; ends.add(i); } return; }
      if (stack.length) opens.get(stack[stack.length - 1]).n++;
      const e = l[l.length - 1];
      if (e === '{' || e === '[') { opens.set(i, { end: -1, n: 0, arr: e === '[' }); stack.push(i); }
    });
    const out = [];
    lines.forEach((l, i) => {
      out.push('<span class="g">' + (i + 1) + '</span>');
      const o = opens.get(i);
      if (o && o.end > i) {
        out.push('<button type="button" class="tog" aria-expanded="true" aria-label="' + esc(t('collapse')) + '">▾</button>' + highlight(l) +
          '<span class="sum" hidden> … ' + esc(t(o.arr ? 'foldItems' : 'foldFields', { n: o.n })) + ' <span class="p">' + esc(lines[o.end].trim()) + '</span></span>\n<span class="fold">');
      } else {
        out.push('<span class="tog-pad"></span>' + highlight(l) + '\n');
        if (ends.has(i)) out.push('</span>');
      }
    });
    return out.join('');
  }

  function primHtml(v) {
    if (v instanceof JNum) return '<span class="n">' + esc(v.raw) + '</span>';
    const t = JSON.stringify(v);
    if (typeof v === 'string') return '<span class="s">' + esc(t) + '</span>';
    if (typeof v === 'number') return '<span class="n">' + t + '</span>';
    if (typeof v === 'boolean') return '<span class="b">' + t + '</span>';
    return '<span class="z">null</span>';
  }
  const P = (c) => '<span class="p">' + c + '</span>';
  const keyHtml = (k) => '<span class="k">' + esc(JSON.stringify(k)) + '</span>' + P(':') + ' ';

  /* ---------- issue panel (shared by all tools) ---------- */
  // The line with the problem (and the line before it, for context), with the exact spot marked.
  function snippetHtml(text, pos) {
    const lc = lineCol(text, pos);
    const lineStart = (p) => text.lastIndexOf('\n', p - 1) + 1;
    const clip = (x) => (x.length > 120 ? x.slice(0, 120) + '…' : x);
    const ls = lineStart(pos);
    let le = text.indexOf('\n', pos); if (le < 0) le = text.length;
    let html = '';
    if (ls > 0) {
      const ps = lineStart(ls - 1);
      const prev = text.slice(ps, ls - 1).replace(/\r$/, '');
      if (prev.trim()) html += '<span class="ln">' + (lc.line - 1) + '</span><span class="ctx">' + esc(clip(prev)) + '</span>\n';
    }
    const line = text.slice(ls, le).replace(/\r$/, '');
    const col = pos - ls;
    const from = Math.max(0, col - 60), to = Math.min(line.length, col + 60);
    const ch = line[col];
    const shown = ch === undefined ? (text[pos] === '\n' || text[pos] === '\r' ? '↵' : ' ') : ch === '\t' ? '→' : INVISIBLE.test(ch) ? '·' : ch;
    html += '<span class="ln">' + lc.line + '</span>' + (from > 0 ? '…' : '') + esc(line.slice(from, col)) +
      '<mark>' + esc(shown) + '</mark>' + esc(line.slice(col + 1, to)) + (to < line.length ? '…' : '');
    return html;
  }
  function describeIssue(text, err) {
    const g = GUIDES[classify(text, err)] || GUIDES.unexpectedChar;
    return { g, fix: text.length <= 5e6 ? repair(text) : null };
  }
  function issueHtml(text, err, d, opts) {
    return '<h3>' + (opts.label ? t('labelTitle', { label: esc(opts.label), title: d.g.title }) : d.g.title) + '</h3>' +
      '<pre class="issue-snippet">' + snippetHtml(text, err.pos) + '</pre>' +
      '<p>' + d.g.why + '</p>' +
      '<p><strong>' + t('howToFix') + '</strong> ' + d.g.how + '</p>' +
      '<div class="issue-actions">' +
        (d.fix ? '<button type="button" class="btn small" data-act="fix"' + (opts.side ? ' data-side="' + opts.side + '"' : '') + '>' + t('fixBtn') + '</button>' : '') +
        (opts.goto ? '<button type="button" class="btn small ghost" data-act="goto">' + t('gotoBtn') + '</button>' : '') +
      '</div>' +
      '<p class="issue-note">' + (d.fix ? t('willFix', { summary: esc(fixSummary(d.fix.fixes)) }) : t('cantFix')) + '</p>';
  }

  /* ---------- shared editor behaviour ---------- */
  const LH = 21, PAD = 12;
  const gutterCache = new WeakMap();
  function setGutter(el, lines) {
    if (gutterCache.get(el) === lines) return;
    gutterCache.set(el, lines);
    const parts = new Array(lines);
    for (let k = 0; k < lines; k++) parts[k] = k + 1;
    el.textContent = parts.join('\n') + '\n\n\n';
  }

  // Replace a textarea's whole text in a way that the browser's own undo (Ctrl+Z) can reverse.
  function replaceText(ta, text) {
    ta.focus();
    let ok = false;
    if (text.length + ta.value.length < 2e6) {
      ta.select();
      try { ok = document.execCommand('insertText', false, text); } catch (e) { /* not supported */ }
    }
    if (!ok || ta.value !== text) ta.value = text;
    ta.setSelectionRange(0, 0);
    ta.scrollTop = 0;
  }

  // Tab inserts indentation. Press Esc first and the next Tab moves focus out of the field as usual.
  function enableTabKey(ta, getUnit) {
    let released = false;
    ta.addEventListener('keydown', (e) => {
      if (composing(e)) return;
      if (e.key === 'Escape') { released = true; return; }
      const wasReleased = released;
      released = false;
      if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || wasReleased) return;
      e.preventDefault();
      const u = getUnit();
      let ok = false;
      try { ok = document.execCommand('insertText', false, u); } catch (err) { /* not supported */ }
      if (!ok) {
        ta.setRangeText(u, ta.selectionStart, ta.selectionEnd, 'end');
        ta.dispatchEvent(new Event('input'));
      }
    });
    ta.addEventListener('blur', () => { released = false; });
  }

  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { /* ignore */ }
      ta.remove(); return ok;
    }
  }
  function readFileInto(file, ta, after) {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => { ta.value = String(r.result); after(); };
    r.onerror = () => toast(t('readFail'));
    r.readAsText(file);
  }
  function attachDrop(ta, after) {
    const box = ta.closest('.editor');
    ['dragenter', 'dragover'].forEach((ev) => box.addEventListener(ev, (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); box.classList.add('drag'); } }));
    ['dragleave', 'drop'].forEach((ev) => box.addEventListener(ev, () => box.classList.remove('drag')));
    box.addEventListener('drop', (e) => {
      if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); readFileInto(e.dataTransfer.files[0], ta, after); }
    });
  }

  /* ---------- beautify / minify page ---------- */
  const SAMPLE = '{"order":{"id":"ORD-20481","created":"2026-03-14T09:26:53Z","status":"shipped","total":129.95,"currency":"USD","paid":true,"coupon":null,' +
    '"customer":{"name":"Ana Souza","email":"ana@example.com","tags":["vip","newsletter"]},' +
    '"items":[{"sku":"KB-104","name":"Mechanical keyboard","qty":1,"price":89.99},{"sku":"MS-220","name":"Wireless mouse","qty":2,"price":19.98}],' +
    '"shipping":{"carrier":"UPS","tracking":"1Z999AA10123456784","address":{"city":"Lisbon","country":"PT","postcode":"1100-148"}}}}';
  const BROKEN_SAMPLE = [
    '{',
    '  // order exported from the old system',
    "  id: 'ORD-20481',",
    '  "status": "shipped",',
    '  "paid": True,',
    '  "coupon": None,',
    '  "total": 129.95,',
    '  "items": [',
    '    {"sku": "KB-104", "qty": 1,},',
    '    {"sku": "MS-220", "qty": 2}',
    '  ],',
    '}',
  ].join('\n');

  // Valid JSON that is one plain value ("text", 42, true, null) rather than an object or a list: often only
  // part of what was meant to be pasted, so the status says so.
  const singleValue = (text) => !/^[\s\ufeff]*[{[]/.test(text);

  function initFormat(mode) {
    const input = $('input'), output = $('output');
    const inGutter = $('inGutter'), outGutter = $('outGutter'), errLine = $('errLine');
    const statusEl = $('status'), statusText = $('statusText');
    const indentSel = $('indent'), sortKeys = $('sortKeys');
    const copyBtn = $('copyBtn'), downloadBtn = $('downloadBtn');
    const unit = () => (!indentSel ? '  ' : indentSel.value === 'tab' ? '\t' : ' '.repeat(+indentSel.value));
    // The help panel sits right under the status bar.
    const issueEl = document.createElement('div');
    issueEl.className = 'issue'; issueEl.hidden = true;
    issueEl.setAttribute('aria-live', 'polite');
    statusEl.after(issueEl);
    let lastOutput = '';
    let lastError = null;
    let pendingFix = null;  // repair result offered in the panel
    let fixNote = null;     // { before, after, summary } after an auto fix, for Undo
    let unwrapText = null;  // inner JSON when the input is a JSON string containing JSON

    function setStatus(kind, html) {
      statusEl.className = 'status' + (kind ? ' ' + kind : '');
      statusText.innerHTML = html;
    }
    function hideIssue() { issueEl.hidden = true; issueEl.innerHTML = ''; pendingFix = null; unwrapText = null; }
    function placeErrLine() {
      if (!lastError) { errLine.hidden = true; return; }
      const top = PAD + (lastError.line - 1) * LH - input.scrollTop;
      errLine.hidden = top < 0 || top > input.clientHeight;
      errLine.style.top = top + 'px';
    }
    function goToError() {
      if (!lastError) return;
      input.focus();
      input.setSelectionRange(lastError.pos, Math.min(lastError.pos + 1, input.value.length));
      input.scrollTop = Math.max(0, (lastError.line - 1) * LH - input.clientHeight / 3);
      placeErrLine();
    }
    function clearOutput() {
      lastOutput = ''; output.textContent = ''; setGutter(outGutter, 1);
      output.classList.remove('folding'); outGutter.hidden = false;
      copyBtn.disabled = downloadBtn.disabled = true;
      if (foldAllBtn) foldAllBtn.disabled = unfoldAllBtn.disabled = true;
    }
    // Buttons, summaries and fold spans come in the same document order, so index k belongs together.
    function setFolds(ks, collapse) {
      const togs = output.querySelectorAll('.tog'), sums = output.querySelectorAll('.sum'), folds = output.querySelectorAll('.fold');
      ks(togs.length).forEach((k) => {
        togs[k].setAttribute('aria-expanded', String(!collapse));
        togs[k].setAttribute('aria-label', t(collapse ? 'expand' : 'collapse'));
        togs[k].textContent = collapse ? '▸' : '▾';
        sums[k].hidden = !collapse;
        folds[k].hidden = collapse;
      });
    }
    const allButRoot = (n) => Array.from({ length: Math.max(0, n - 1) }, (x, k) => k + 1);
    output.addEventListener('click', (e) => {
      const b = e.target.closest('button.tog');
      if (!b) return;
      const k = Array.prototype.indexOf.call(output.querySelectorAll('.tog'), b);
      setFolds(() => [k], b.getAttribute('aria-expanded') === 'true');
    });
    const foldAllBtn = $('foldAllBtn'), unfoldAllBtn = $('unfoldAllBtn');
    if (foldAllBtn) {
      foldAllBtn.addEventListener('click', () => { setFolds((n) => (n ? [0] : []), false); setFolds(allButRoot, true); });
      unfoldAllBtn.addEventListener('click', () => setFolds((n) => Array.from({ length: n }, (x, k) => k), false));
    }
    function applyText(newText, summary) {
      const before = input.value;
      replaceText(input, newText);
      fixNote = summary ? { before, after: input.value, summary } : null;
      runFormat();
    }

    issueEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      if (btn.dataset.act === 'goto') goToError();
      else if (btn.dataset.act === 'fix' && pendingFix) applyText(pendingFix.text, fixSummary(pendingFix.fixes));
      else if (btn.dataset.act === 'unwrap' && unwrapText !== null) applyText(unwrapText, t('unwrapped'));
    });
    statusEl.addEventListener('click', (e) => {
      if (!e.target.closest('button[data-act="undo"]') || !fixNote) return;
      const before = fixNote.before;
      fixNote = null;
      replaceText(input, before);
      runFormat();
    });

    function runFormat() {
      const text = input.value;
      setGutter(inGutter, countLines(text));
      $('inMeta').textContent = text ? fmtBytes(byteLength(text)) : '';
      lastError = null; placeErrLine();
      hideIssue();
      if (fixNote && fixNote.after !== text) fixNote = null; // edited since the fix: Undo no longer applies
      drafts.set('sj-' + mode, text.length < 1e6 ? text : '');

      if (!text.trim()) {
        clearOutput();
        setStatus('', t('start'));
        return;
      }
      try {
        validate(text);
      } catch (e) {
        clearOutput();
        if (e && e.jsonError) {
          const lc = lineCol(text, e.pos);
          lastError = { pos: e.pos, line: lc.line, col: lc.col };
          placeErrLine();
          setStatus('bad', t('statusErr', { line: N(lc.line), col: N(lc.col), msg: esc(e.msg) }));
          const d = describeIssue(text, e);
          pendingFix = d.fix;
          issueEl.className = 'issue';
          issueEl.innerHTML = issueHtml(text, e, d, { goto: true });
          issueEl.hidden = false;
        } else {
          setStatus('bad', t('tooDeep'));
        }
        return;
      }

      let out;
      try {
        if (sortKeys && sortKeys.checked) {
          const sorted = sortJSON(text);
          out = mode === 'minify' ? sorted : beautify(sorted, unit());
        } else {
          out = mode === 'minify' ? minify(text) : beautify(text, unit());
        }
      } catch (e) {
        clearOutput();
        setStatus('bad', t('sortFail'));
        return;
      }
      lastOutput = out;
      const lines = countLines(out);
      const folding = mode === 'beautify' && out.length < 3e6 && lines < 200000;
      if (folding) output.innerHTML = foldHtml(out);
      else if (out.length < 3e6) output.innerHTML = highlight(out); else output.textContent = out;
      output.classList.toggle('folding', folding);
      outGutter.hidden = folding;
      setGutter(outGutter, lines);
      copyBtn.disabled = downloadBtn.disabled = false;
      if (foldAllBtn) foldAllBtn.disabled = unfoldAllBtn.disabled = !folding || !output.querySelector('.tog');

      const inB = byteLength(text), outB = byteLength(out);
      let msg;
      if (mode === 'minify') {
        const pct = inB ? Math.round((1 - outB / inB) * 100) : 0;
        msg = '<strong>' + t('valid') + '</strong> ' + t(pct > 0 ? 'minifiedSmaller' : 'minifiedSame', { from: fmtBytes(inB), to: fmtBytes(outB), pct });
      } else {
        msg = '<strong>' + t('valid') + '</strong> ' + t('beautifiedInfo', { lines, size: fmtBytes(outB) });
      }
      const one = singleValue(text);
      if (one) msg = '<strong>' + t('valid') + '</strong> ' + t('singleValue');
      if (fixNote) msg += ' ' + t('autoFixDone', { summary: esc(fixNote.summary) }) + '<button type="button" class="goto" data-act="undo">' + t('undo') + '</button>';
      setStatus(one ? 'warn' : 'ok', msg);

      // Valid, but a string that holds more JSON ("double-encoded"): offer to unwrap it.
      if (text.length < 5e6 && /^[\s\ufeff]*"/.test(text)) {
        const v = parseJSON(text);
        if (/^\s*[{[]/.test(v)) {
          try {
            validate(v);
            unwrapText = v;
            issueEl.className = 'issue info';
            issueEl.innerHTML = '<h3>' + t('unwrapTitle') + '</h3><p>' + t('unwrapBody') + '</p>' +
              '<div class="issue-actions"><button type="button" class="btn small" data-act="unwrap">' + t('unwrapBtn') + '</button></div>';
            issueEl.hidden = false;
          } catch (e) { /* the string isn't JSON: nothing to suggest */ }
        }
      }
    }
    const scheduleFormat = debounce(runFormat, () => (input.value.length > 1e6 ? 400 : 120));

    input.addEventListener('input', scheduleFormat);
    input.addEventListener('scroll', () => { inGutter.scrollTop = input.scrollTop; placeErrLine(); });
    output.addEventListener('scroll', () => { outGutter.scrollTop = output.scrollTop; });
    enableTabKey(input, unit);
    if (indentSel) indentSel.addEventListener('change', () => { store.set('sj-indent', indentSel.value); runFormat(); });
    if (sortKeys) sortKeys.addEventListener('change', () => { store.set('sj-sort', sortKeys.checked ? '1' : ''); runFormat(); });

    copyBtn.addEventListener('click', async () => { toast(t((await copyText(lastOutput)) ? 'copied' : 'copyFail')); });
    downloadBtn.addEventListener('click', () => {
      const blob = new Blob([lastOutput], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = mode === 'minify' ? 'minified.json' : 'formatted.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    $('clearBtn').addEventListener('click', () => { input.value = ''; runFormat(); input.focus(); });
    // Beautify gets the compact sample to expand; Minify gets an indented one, so there is something to compress.
    $('sampleBtn').addEventListener('click', () => { input.value = mode === 'minify' ? beautify(SAMPLE, '    ') : SAMPLE; runFormat(); });
    const brokenBtn = $('brokenBtn');
    if (brokenBtn) brokenBtn.addEventListener('click', () => { input.value = BROKEN_SAMPLE; runFormat(); });
    $('fileInput').addEventListener('change', (e) => { readFileInto(e.target.files[0], input, runFormat); e.target.value = ''; });
    attachDrop(input, runFormat);

    const savedIndent = store.get('sj-indent');
    if (indentSel && savedIndent) indentSel.value = savedIndent;
    if (sortKeys) sortKeys.checked = store.get('sj-sort') === '1';
    input.value = drafts.get('sj-' + mode) || '';
    runFormat();
  }

  /* ---------- compare page ---------- */
  function childPath(path, k) {
    if (typeof k === 'number') return path + '[' + k + ']';
    return /^[A-Za-z_$][\w$]*$/.test(k) ? path + '.' + k : path + '[' + JSON.stringify(k) + ']';
  }
  const IND = '  ';
  function valueLines(v, depth, prefix, suffix, out) {
    const ind = IND.repeat(depth);
    if (Array.isArray(v)) {
      if (!v.length) { out.push(ind + prefix + P('[]') + suffix); return out; }
      out.push(ind + prefix + P('['));
      v.forEach((x, k) => valueLines(x, depth + 1, '', k < v.length - 1 ? P(',') : '', out));
      out.push(ind + P(']') + suffix);
    } else if (isObj(v)) {
      const ks = Object.keys(v);
      if (!ks.length) { out.push(ind + prefix + P('{}') + suffix); return out; }
      out.push(ind + prefix + P('{'));
      ks.forEach((k, idx) => valueLines(v[k], depth + 1, keyHtml(k), idx < ks.length - 1 ? P(',') : '', out));
      out.push(ind + P('}') + suffix);
    } else out.push(ind + prefix + primHtml(v) + suffix);
    return out;
  }
  // Valid JSON text -> a value like JSON.parse gives, except that numbers are JNum (their exact text)
  // and objects have no prototype (so a "__proto__" key is an ordinary key). Duplicate keys: the last wins.
  function exactValue(text) {
    const tree = parseTree(text), src = tree.src;
    const build = (nd) => {
      if (nd.t === 'a') return nd.e.map(build);
      if (nd.t === 'o') { const o = Object.create(null); nd.e.forEach((x) => { o[x.k] = build(x.v); }); return o; }
      const raw = src.slice(nd.p, nd.q), c = raw[0];
      return c === '"' ? JSON.parse(raw) : c === 't' ? true : c === 'f' ? false : c === 'n' ? null : new JNum(raw);
    };
    return build(tree.root);
  }
  // The same number written differently (1, 1.0, 1e0, 10e-1) gives the same key; different numbers never do,
  // however many digits they have.
  function numKey(raw) {
    const m = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(raw);
    if (!m) return raw;
    const frac = m[3] || '';
    let digits = (m[2] + frac).replace(/^0+/, ''), exp = (+m[4] || 0) - frac.length;
    if (!digits) return '0';
    const z = /0*$/.exec(digits)[0].length;
    digits = digits.slice(0, digits.length - z); exp += z;
    return m[1] + digits + 'e' + exp;
  }
  function samePrim(a, b) {
    return a instanceof JNum && b instanceof JNum ? numKey(a.raw) === numKey(b.raw) : a === b;
  }
  // JSON.stringify that writes JNum numbers as their exact text.
  function toText(v) {
    if (v instanceof JNum) return v.raw;
    if (Array.isArray(v)) return '[' + v.map(toText).join(',') + ']';
    if (isObj(v)) return '{' + Object.keys(v).map((k) => JSON.stringify(k) + ':' + toText(v[k])).join(',') + '}';
    return JSON.stringify(v);
  }
  function short(v) {
    const t = toText(v);
    return t.length > 40 ? t.slice(0, 37) + '…' : t;
  }

  function merge(a, b, inA, inB, path, depth, prefix, sufA, sufB, rows, changes) {
    if (inA && !inB) {
      changes.push({ kind: 'del', path, row: rows.length, a });
      valueLines(a, depth, prefix, sufA, []).forEach((l) => rows.push({ kind: 'del', l, r: null }));
      return;
    }
    if (!inA && inB) {
      changes.push({ kind: 'add', path, row: rows.length, b });
      valueLines(b, depth, prefix, sufB, []).forEach((r) => rows.push({ kind: 'add', l: null, r }));
      return;
    }
    const ta = typeOf(a), tb = typeOf(b);
    const ind = IND.repeat(depth);
    if (ta === tb && (ta === 'object' || ta === 'array')) {
      const isArr = ta === 'array';
      const open = isArr ? '[' : '{', close = isArr ? ']' : '}';
      const lenA = isArr ? a.length : Object.keys(a).length;
      const lenB = isArr ? b.length : Object.keys(b).length;
      if (!lenA && !lenB) { rows.push({ kind: 'same', l: ind + prefix + P(open + close) + sufA, r: ind + prefix + P(open + close) + sufB }); return; }
      rows.push({ kind: 'same', l: ind + prefix + P(open), r: ind + prefix + P(open) });
      if (isArr) {
        const max = Math.max(a.length, b.length);
        for (let k = 0; k < max; k++) {
          merge(a[k], b[k], k < a.length, k < b.length, childPath(path, k), depth + 1, '',
            k < a.length - 1 ? P(',') : '', k < b.length - 1 ? P(',') : '', rows, changes);
        }
      } else {
        const ka = Object.keys(a), kb = Object.keys(b);
        const ia = new Map(ka.map((k, x) => [k, x])), ib = new Map(kb.map((k, x) => [k, x]));
        const keys = ka.concat(kb.filter((k) => !ia.has(k)));
        keys.forEach((k) => {
          const xa = ia.has(k), xb = ib.has(k);
          merge(xa ? a[k] : undefined, xb ? b[k] : undefined, xa, xb, childPath(path, k), depth + 1, keyHtml(k),
            xa && ia.get(k) < ka.length - 1 ? P(',') : '', xb && ib.get(k) < kb.length - 1 ? P(',') : '', rows, changes);
        });
      }
      rows.push({ kind: 'same', l: ind + P(close) + sufA, r: ind + P(close) + sufB });
      return;
    }
    if (ta === tb && samePrim(a, b)) {
      rows.push({ kind: 'same', l: ind + prefix + primHtml(a) + sufA, r: ind + prefix + primHtml(b) + sufB });
      return;
    }
    changes.push({ kind: 'chg', path, row: rows.length, a, b });
    const la = valueLines(a, depth, prefix, sufA, []), lb = valueLines(b, depth, prefix, sufB, []);
    const max = Math.max(la.length, lb.length);
    for (let k = 0; k < max; k++) rows.push({ kind: 'chg', l: la[k] ?? null, r: lb[k] ?? null });
  }

  function parseSide(text, label) {
    if (!text.trim()) return { empty: true };
    try { validate(text); return { value: exactValue(text) }; }
    catch (e) {
      if (e && e.jsonError) {
        const lc = lineCol(text, e.pos);
        return { error: t('sideError', { label, line: N(lc.line), col: N(lc.col), msg: e.msg }), err: e, text };
      }
      return { error: t('sideUnreadable', { label }) };
    }
  }

  function renderDiff(rows, onlyDiffs) {
    const keep = new Uint8Array(rows.length);
    if (onlyDiffs) {
      const C = 2;
      rows.forEach((r, x) => { if (r.kind !== 'same') for (let k = Math.max(0, x - C); k <= Math.min(rows.length - 1, x + C); k++) keep[k] = 1; });
    } else keep.fill(1);
    let ln = 0, rn = 0, skipped = 0;
    const html = ['<table><colgroup><col class="ln-col"><col><col class="ln-col"><col></colgroup><tbody>'];
    const flushGap = () => {
      if (skipped) { html.push('<tr class="gap"><td colspan="4">' + t('unchangedLines', { n: skipped }) + '</td></tr>'); skipped = 0; }
    };
    rows.forEach((r, x) => {
      if (r.l !== null) ln++;
      if (r.r !== null) rn++;
      if (!keep[x]) { skipped++; return; }
      flushGap();
      html.push('<tr class="' + r.kind + '" data-i="' + x + '">' +
        '<td class="ln l-ln">' + (r.l !== null ? ln : '') + '</td><td class="code l">' + (r.l ?? '') + '</td>' +
        '<td class="ln r-ln">' + (r.r !== null ? rn : '') + '</td><td class="code r">' + (r.r ?? '') + '</td></tr>');
    });
    flushGap();
    html.push('</tbody></table>');
    $('diff').innerHTML = html.join('');
  }

  const CMP_SAMPLE_LEFT = JSON.stringify({ name: 'checkout-service', version: '2.3.0', port: 8080, debug: true,
    database: { host: 'db.internal', pool: 10, ssl: false }, features: ['coupons', 'gift-cards'], owner: 'payments' }, null, 2);
  const CMP_SAMPLE_RIGHT = JSON.stringify({ version: '2.4.0', name: 'checkout-service', port: 8080,
    database: { host: 'db.internal', pool: 25, ssl: true, timeoutMs: 3000 }, features: ['coupons', 'gift-cards', 'wallets'], owner: 'payments' }, null, 2);

  function initCompare() {
    const left = $('left'), right = $('right');
    const sides = { left, right };
    const gutters = { left: $('leftGutter'), right: $('rightGutter') };
    const updateGutter = (ta) => setGutter(gutters[ta.id], countLines(ta.value));
    const issuesEl = document.createElement('div');
    issuesEl.className = 'issues';
    $('diffSummary').after(issuesEl);
    let fixes = {};

    function runCompare() {
      const lt = left.value, rt = right.value;
      updateGutter(left); updateGutter(right);
      drafts.set('sj-left', lt.length < 5e5 ? lt : '');
      drafts.set('sj-right', rt.length < 5e5 ? rt : '');
      $('leftMeta').textContent = lt ? fmtBytes(byteLength(lt)) : '';
      $('rightMeta').textContent = rt ? fmtBytes(byteLength(rt)) : '';
      const sum = $('diffSummary'), diffEl = $('diff'), list = $('changeList');
      const A = parseSide(lt, t('original')), B = parseSide(rt, t('changed'));
      diffEl.innerHTML = ''; list.innerHTML = ''; issuesEl.innerHTML = ''; fixes = {};
      if (A.error || B.error) {
        sum.innerHTML = [A.error, B.error].filter(Boolean).map((m) => '<span class="chip err">' + esc(m) + '</span>').join('');
        [[A, t('original'), 'left'], [B, t('changed'), 'right']].forEach(([side_, label, side]) => {
          if (!side_.err) return;
          const d = describeIssue(side_.text, side_.err);
          fixes[side] = d.fix;
          issuesEl.insertAdjacentHTML('beforeend', '<div class="issue">' + issueHtml(side_.text, side_.err, d, { label, side }) + '</div>');
        });
        return;
      }
      if (A.empty || B.empty) {
        sum.innerHTML = (A.empty && B.empty) ? '' : '<span class="chip same">' + t('pasteBoth') + '</span>';
        return;
      }
      const rows = [], changes = [];
      try {
        merge(A.value, B.value, true, true, '$', 0, '', '', '', rows, changes);
      } catch (e) {
        sum.innerHTML = '<span class="chip err">' + t('cmpTooLarge') + '</span>';
        return;
      }

      const counts = { add: 0, del: 0, chg: 0 };
      changes.forEach((c) => counts[c.kind]++);
      if (!changes.length) {
        sum.innerHTML = '<span class="chip same">' + t('noDiff') + '</span>';
      } else {
        sum.innerHTML =
          '<span class="chip add">' + t('nAdded', { n: counts.add }) + '</span>' +
          '<span class="chip del">' + t('nRemoved', { n: counts.del }) + '</span>' +
          '<span class="chip chg">' + t('nChanged', { n: counts.chg }) + '</span>';
      }
      renderDiff(rows, $('onlyDiffs').checked && changes.length > 0);

      const tags = { add: t('tagAdded'), del: t('tagRemoved'), chg: t('tagChanged') };
      list.innerHTML = changes.slice(0, 2000).map((c) => {
        const detail = c.kind === 'chg' ? short(c.a) + ' → ' + short(c.b) : short(c.kind === 'add' ? c.b : c.a);
        return '<li><span class="tag ' + c.kind + '">' + tags[c.kind] + '</span><span><button type="button" data-row="' + c.row + '">' + esc(c.path) + '</button> <span class="meta">' + esc(detail) + '</span></span></li>';
      }).join('') + (changes.length > 2000 ? '<li>' + t('andMore', { n: changes.length - 2000 }) + '</li>' : '');
    }

    issuesEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act="fix"]');
      if (!btn || !fixes[btn.dataset.side]) return;
      const fix = fixes[btn.dataset.side];
      replaceText(sides[btn.dataset.side], fix.text);
      toast(t('fixedToast'));
      runCompare();
    });
    $('changeList').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-row]');
      if (!btn) return;
      const tr = $('diff').querySelector('tr[data-i="' + btn.dataset.row + '"]');
      if (!tr) return;
      tr.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      tr.classList.remove('flash'); void tr.offsetWidth; tr.classList.add('flash');
    });
    const scheduleCompare = debounce(runCompare, () => (left.value.length + right.value.length > 1e6 ? 500 : 200));
    [left, right].forEach((ta) => {
      ta.addEventListener('input', () => { updateGutter(ta); scheduleCompare(); });
      ta.addEventListener('scroll', () => { gutters[ta.id].scrollTop = ta.scrollTop; });
      enableTabKey(ta, () => IND);
      attachDrop(ta, runCompare);
    });
    $('onlyDiffs').addEventListener('change', runCompare);
    $('swapBtn').addEventListener('click', () => { const t = left.value; left.value = right.value; right.value = t; runCompare(); });
    $('cmpClearBtn').addEventListener('click', () => { left.value = right.value = ''; runCompare(); left.focus(); });
    $('cmpSampleBtn').addEventListener('click', () => {
      left.value = CMP_SAMPLE_LEFT;
      right.value = CMP_SAMPLE_RIGHT;
      runCompare();
    });

    left.value = drafts.get('sj-left') || '';
    right.value = drafts.get('sj-right') || '';
    runCompare();
  }

  /* ---------- edit commands ----------
   * `path = value` sets values (adding fields that are missing), `delete path`, `rename path to name`,
   * and a bare `path` finds values. The JSON is read into a tree that remembers where each value sits in
   * the text; only objects and arrays that change are written again, everything else is copied as it was,
   * so numbers, key order and layout stay exactly the same. */
  const cmdErr = (key, vars) => ({ cmdError: true, key, vars: vars || {} });

  // Nodes: { t: 'o' | 'a' | 'v', p: start, q: end, e: entries }. Object entries are { k, kp, kq, v }
  // (key, where the quoted key starts and ends, value); array entries are nodes. Expects valid JSON.
  function parseTree(src) {
    const n = src.length;
    let i = src.charCodeAt(0) === 0xfeff ? 1 : 0;
    const ws = () => { for (; i < n; i++) { const c = src.charCodeAt(i); if (c !== 32 && c !== 10 && c !== 13 && c !== 9) break; } };
    const strEnd = (j) => { for (j++; ;) { const c = src.charCodeAt(j); if (c === 92) j += 2; else if (c === 34) return j + 1; else j++; } };
    function value() {
      ws();
      const p = i, c = src.charCodeAt(i);
      if (c === 123 || c === 91) {
        const isO = c === 123, close = isO ? 125 : 93, e = [];
        i++; ws();
        if (src.charCodeAt(i) === close) i++;
        else for (;;) {
          if (isO) {
            ws();
            const kp = i, kq = strEnd(i), raw = src.slice(kp + 1, kq - 1);
            i = kq; ws(); i++;
            e.push({ k: raw.indexOf('\\') < 0 ? raw : JSON.parse(src.slice(kp, kq)), kp, kq, v: value() });
          } else e.push(value());
          ws();
          if (src.charCodeAt(i++) === close) break;
        }
        return { t: isO ? 'o' : 'a', p, q: i, e };
      }
      let j = i;
      if (c === 34) j = strEnd(i);
      else while (j < n) { const d = src.charCodeAt(j); if (d === 44 || d === 93 || d === 125 || d === 32 || d === 10 || d === 13 || d === 9) break; j++; }
      i = j;
      return { t: 'v', p, q: j };
    }
    const root = value();
    const ind = /\n([ \t]+)\S/.exec(src);
    return { src, root, start: root.p, end: root.q, multi: /\n[ \t]*\S/.test(src), unit: ind ? (ind[1][0] === '\t' ? '\t' : ind[1]) : '  ' };
  }

  const isNameCh = (c) => c !== undefined && !/[\s.[\]=!<>~"'()]/.test(c);
  // Segments: key, idx, all (* or [*]), append ([]), filter ([?cond]), deep (..). `rel`: inside a condition.
  function parsePath(s, i, rel) {
    const segs = [];
    const ws = () => { while (s[i] === ' ' || s[i] === '\t') i++; };
    const name = () => { let j = i; while (isNameCh(s[j])) j++; const w = s.slice(i, j); i = j; return w; };
    const keySeg = (w) => (w === '*' ? { k: 'all' } : { k: 'key', name: w });
    function quoted() {
      const q = s[i];
      let j = i + 1;
      while (j < s.length && s[j] !== q) j += s[j] === '\\' ? 2 : 1;
      if (j >= s.length) throw cmdErr('bracket');
      const raw = s.slice(i + 1, j);
      i = j + 1;
      if (q === "'") return raw.replace(/\\(.)/g, '$1');
      try { return JSON.parse('"' + raw + '"'); } catch (e) { return raw; }
    }
    function literal(paren) {
      let j = i;
      while (j < s.length) {
        const c = s[j];
        if (c === '"' || c === "'") { const q = c; j++; while (j < s.length && s[j] !== q) j += s[j] === '\\' ? 2 : 1; j++; continue; }
        if (c === ']' || (paren && c === ')')) break;
        j++;
      }
      const raw = s.slice(i, j).trim();
      i = j;
      if (!raw) throw cmdErr('filter');
      try { validate(raw); return decodePrim(raw); } catch (e) { /* not JSON: a quoted or plain word */ }
      const m = /^'([\s\S]*)'$/.exec(raw);
      return m ? m[1] : raw;
    }
    function filter() {
      ws();
      const paren = s[i] === '(';
      if (paren) i++;
      const r = parsePath(s, i, true);
      i = r.i; ws();
      const om = /^(==|!=|>=|<=|=|>|<|~)/.exec(s.slice(i, i + 2));
      let op = null, v;
      if (om) { op = om[1] === '=' ? '==' : om[1]; i += om[1].length; ws(); v = literal(paren); }
      else if (!r.segs.length) throw cmdErr('filter');
      ws();
      if (paren) { if (s[i] !== ')') throw cmdErr('filter'); i++; ws(); }
      return { segs: r.segs, op, v };
    }

    ws();
    if (s[i] === (rel ? '@' : '$') && !isNameCh(s[i + 1])) i++;
    let first = true;
    for (;;) {
      const c = s[i];
      if (c === '.') {
        const deep = s[i + 1] === '.';
        i += deep ? 2 : 1;
        if (deep) segs.push({ k: 'deep' });
        if (deep && s[i] === '[') continue;
        const w = name();
        if (!w) throw cmdErr(deep ? 'deep' : 'path', { at: s.slice(Math.max(0, i - 1), i + 12) });
        segs.push(keySeg(w));
      } else if (c === '[') {
        i++; ws();
        let g;
        const d = s[i];
        if (d === ']') g = { k: 'append' };
        else if (d === '*') { i++; g = { k: 'all' }; }
        else if (d === '"' || d === "'") g = { k: 'key', name: quoted() };
        else if (d === '?') { i++; g = { k: 'filter', f: filter() }; }
        else {
          const m = /^-?\d+/.exec(s.slice(i, i + 20));
          if (!m) throw cmdErr(i >= s.length ? 'bracket' : 'path', { at: s.slice(i - 1, i + 12) });
          i += m[0].length; g = { k: 'idx', n: +m[0] };
        }
        ws();
        if (s[i] !== ']') throw cmdErr('bracket');
        i++;
        segs.push(g);
      } else if (first && isNameCh(c)) segs.push(keySeg(name()));
      else break;
      first = false;
    }
    if (segs.length && segs[segs.length - 1].k === 'deep') throw cmdErr('deep');
    return { segs, i };
  }

  // A primitive's value: strings and booleans as themselves, numbers as { num: text } (exact), objects and arrays as { box }.
  function decodePrim(raw) {
    const c = raw[0];
    if (c === '"') return JSON.parse(raw);
    if (c === 't') return true;
    if (c === 'f') return false;
    if (c === 'n') return null;
    if (c === '{' || c === '[') return { box: minify(raw) };
    return { num: raw };
  }
  function numCmp(x, y) {
    if (/^-?\d+$/.test(x) && /^-?\d+$/.test(y)) { const a = BigInt(x), b = BigInt(y); return a < b ? -1 : a > b ? 1 : 0; }
    const d = Number(x) - Number(y);
    return d < 0 ? -1 : d > 0 ? 1 : 0;
  }
  const primKind = (x) => (x === null ? 'null' : typeof x === 'object' ? (x.num !== undefined ? 'num' : 'box') : typeof x);
  function cmpOp(a, op, b) {
    if (op === '~') {
      const as = typeof a === 'string' ? a : primKind(a) === 'num' ? a.num : null;
      const bs = typeof b === 'string' ? b : primKind(b) === 'num' ? b.num : String(b);
      return as !== null && as.toLowerCase().includes(bs.toLowerCase());
    }
    const ka = primKind(a), kb = primKind(b);
    if (op === '==' || op === '!=') {
      let eq = ka === kb;
      if (eq && ka === 'num') eq = numCmp(a.num, b.num) === 0;
      else if (eq && ka === 'box') eq = a.box === b.box;
      else if (eq) eq = a === b;
      return op === '==' ? eq : !eq;
    }
    let d;
    if (ka === 'num' && kb === 'num') d = numCmp(a.num, b.num);
    else if (ka === 'string' && kb === 'string') d = a < b ? -1 : a > b ? 1 : 0;
    else return false;
    return op === '>' ? d > 0 : op === '<' ? d < 0 : op === '>=' ? d >= 0 : d <= 0;
  }
  const nodeValue = (tree, nd) => decodePrim(tree.src.slice(nd.p, nd.q));
  const kids = (nd, fn) => nd.e.forEach((x, j) => fn(nd.t === 'o' ? x.v : x, j));

  // Slots: { node, c: container, i: index in it, up: the container's slot }. With `create`, also
  // returns `pending`: objects that lack the key (and arrays to append to) when setting.
  function select(tree, segs, create, start) {
    let cur = [{ node: start || tree.root, c: null, i: -1, up: null }];
    const pending = [], pendingSeen = new Set();
    const keysToEnd = segs.map((g, k) => segs.slice(k).every((x) => x.k === 'key'));
    const addPending = (sl, x) => { if (!pendingSeen.has(sl.node)) { pendingSeen.add(sl.node); pending.push(Object.assign({ at: sl }, x)); } };
    const last = segs.length - 1;
    segs.forEach((g, si) => {
      if (g.k === 'deep') {
        const out = [], seen = new Set();
        cur.forEach((sl) => {
          const stack = [sl];
          while (stack.length) {
            const x = stack.pop();
            if (seen.has(x.node)) continue;
            seen.add(x.node); out.push(x);
            const nd = x.node;
            if (nd.t !== 'v') for (let j = nd.e.length - 1; j >= 0; j--) stack.push({ node: nd.t === 'o' ? nd.e[j].v : nd.e[j], c: nd, i: j, up: x });
          }
        });
        cur = out;
        return;
      }
      const next = [];
      cur.forEach((sl) => {
        const nd = sl.node;
        if (g.k === 'key') {
          if (nd.t !== 'o') return;
          let hit = false;
          nd.e.forEach((x, j) => { if (x.k === g.name) { hit = true; next.push({ node: x.v, c: nd, i: j, up: sl }); } });
          if (!hit && create && keysToEnd[si]) addPending(sl, { keys: segs.slice(si).map((x) => x.name) });
        } else if (g.k === 'idx') {
          if (nd.t !== 'a') return;
          const j = g.n < 0 ? nd.e.length + g.n : g.n;
          if (j >= 0 && j < nd.e.length) next.push({ node: nd.e[j], c: nd, i: j, up: sl });
          else if (create && si === last && j === nd.e.length) addPending(sl, { append: true });
        } else if (g.k === 'append') {
          if (nd.t === 'a' && create) addPending(sl, { append: true });
        } else if (nd.t !== 'v') {
          kids(nd, (v, j) => { if (g.k === 'all' || passes(tree, v, g.f)) next.push({ node: v, c: nd, i: j, up: sl }); });
        }
      });
      cur = next;
    });
    return { slots: cur, pending };
  }
  function passes(tree, nd, f) {
    const targets = f.segs.length ? select(tree, f.segs, false, nd).slots.map((s) => s.node) : [nd];
    if (!f.op) return targets.length > 0;
    return targets.some((x) => cmpOp(x.t === 'v' ? nodeValue(tree, x) : { box: minify(tree.src.slice(x.p, x.q)) }, f.op, f.v));
  }

  // Parse a command. The value after "=" may be JSON, almost-JSON that auto fix can repair, or plain text.
  function parseCommand(cmd) {
    let s = cmd.trim(), kind = 'find', m;
    if ((m = /^(?:delete|del|remove)\s+/i.exec(s))) { kind = 'delete'; s = s.slice(m[0].length); }
    else if ((m = /^rename\s+/i.exec(s))) { kind = 'rename'; s = s.slice(m[0].length); }
    const { segs, i } = parsePath(s, 0, false);
    const rest = s.slice(i).trim();
    if (kind === 'rename') {
      const r = /^(?:to\s+|=>|->)\s*([\s\S]+)$/i.exec(rest);
      if (!r || !segs.length) throw cmdErr(segs.length || i ? 'rename' : 'root');
      let name = r[1].trim();
      if (/^"[\s\S]*"$/.test(name)) { try { name = JSON.parse(name); } catch (e) { /* keep as typed */ } }
      else if (/^'[\s\S]*'$/.test(name)) name = name.slice(1, -1);
      return { kind, segs, name };
    }
    let value;
    if (rest[0] === '=') {
      if (kind !== 'find') throw cmdErr('path', { at: rest.slice(0, 12) });
      if (rest[1] === '=') throw cmdErr('doubleEq');
      if (!i) throw cmdErr('noPath');
      kind = 'set';
      const v = rest.slice(1).trim();
      if (!v) throw cmdErr('noValue');
      try { validate(v); value = minify(v); } catch (e) {
        const r = repair(v);
        value = r ? minify(r.text) : JSON.stringify(v);
      }
    } else if (rest) throw cmdErr('path', { at: rest.slice(0, 12) });
    const ap = segs.findIndex((g) => g.k === 'append');
    if (ap >= 0 && (kind !== 'set' || ap !== segs.length - 1)) throw cmdErr('append');
    if (kind === 'delete' && !segs.length) throw cmdErr('root');
    return { kind, segs, value };
  }

  // Before a container changes for the first time, remember its layout, so it is written back the same way.
  function touch(tree, nd) {
    if (nd.d) return;
    nd.d = true;
    const e = nd.e, src = tree.src;
    if (!e.length) return;
    const isO = nd.t === 'o';
    const startOf = (x) => (isO ? x.kp : x.p), endOf = (x) => (isO ? x.v.q : x.q);
    nd.L = {
      lead: src.slice(nd.p + 1, startOf(e[0])),
      trail: src.slice(endOf(e[e.length - 1]), nd.q - 1),
      gap: e.length > 1 ? src.slice(endOf(e[0]), startOf(e[1])) : null,
      colon: isO ? src.slice(e[0].kq, e[0].v.p) : null,
    };
  }
  const touchUp = (tree, sl) => { for (let u = sl; u; u = u.up) touch(tree, u.node); };

  // Writes the tree as text. `marks` collects where new ('add') and changed ('chg') values ended up.
  function writeTree(tree, marks) {
    const { src, multi, unit } = tree;
    const lineIndent = (p) => { const ls = src.lastIndexOf('\n', p - 1) + 1; return /^[ \t]*/.exec(src.slice(ls, p))[0]; };
    const parts = [];
    let len = 0;
    const put = (s) => { parts.push(s); len += s.length; };
    const mark = (from, kind) => { if (marks && len > from) marks.push({ from, to: len, kind }); };
    // ci: the indentation of the line a new value starts on, or null to keep it on one line.
    function emit(v, ci) {
      const from = len;
      if (v.f !== undefined) { put(ci === null ? v.f : beautify(v.f, unit).replace(/\n/g, '\n' + ci)); if (v.h) mark(from, v.h); return; }
      if (!v.d) { put(src.slice(v.p, v.q)); return; }
      const isO = v.t === 'o', e = v.e;
      if (!e.length) { put(isO ? '{}' : '[]'); return; }
      let lead, trail, gap = null, colon = null;
      if (v.L) ({ lead, trail, gap, colon } = v.L);
      else { const b = lineIndent(v.p); lead = multi ? '\n' + b + unit : ''; trail = multi ? '\n' + b : ''; }
      if (colon === null) colon = multi ? ': ' : ':';
      if (gap === null) gap = ',' + (lead.includes('\n') ? lead : lead || (multi ? ' ' : ''));
      const inner = lead.includes('\n') ? lead.slice(lead.lastIndexOf('\n') + 1) : null;
      put((isO ? '{' : '[') + lead);
      e.forEach((x, k) => {
        if (k) put(gap);
        if (!isO) { emit(x, inner); return; }
        const orig = x.kp !== undefined, ks = len;
        put(x.kr !== undefined ? x.kr : orig ? src.slice(x.kp, x.kq) : JSON.stringify(x.k));
        if (x.kr !== undefined) mark(ks, 'chg');
        put(x.c !== undefined ? x.c : orig && x.v.p !== undefined ? src.slice(x.kq, x.v.p) : colon);
        emit(x.v, inner);
        if (!orig) mark(ks, 'add');
      });
      put(trail + (isO ? '}' : ']'));
    }
    put(src.slice(0, tree.start));
    emit(tree.root, multi ? '' : null);
    put(src.slice(tree.end));
    return parts.join('');
  }

  // Removes the slots' values. Returns where the objects and lists that this left empty now are,
  // as entry indexes from the root, so they can be found again in the new text.
  function deleteSlots(tree, slots) {
    slots.forEach((sl) => touchUp(tree, sl.up));
    const byC = new Map();
    slots.forEach((sl) => { if (!byC.has(sl.c)) byC.set(sl.c, { set: new Set(), slot: sl.up }); byC.get(sl.c).set.add(sl.i); });
    const emptied = [];
    byC.forEach(({ set, slot }, ct) => {
      ct.e = ct.e.filter((x, j) => !set.has(j));
      if (!ct.e.length && slot.c) emptied.push(slot);
    });
    const paths = [];
    emptied.forEach((s) => {
      const path = [];
      for (let u = s; u.c; u = u.up) {
        const j = u.c.t === 'o' ? u.c.e.findIndex((x) => x.v === u.node) : u.c.e.indexOf(u.node);
        if (j < 0) return; // inside something that was deleted as well
        path.unshift(j);
      }
      paths.push(path);
    });
    return paths;
  }
  function removeAt(text, paths) {
    const tree = parseTree(text);
    const slots = [];
    paths.forEach((path) => {
      let sl = { node: tree.root, c: null, i: -1, up: null };
      for (const j of path) {
        const nd = sl.node;
        if (nd.t === 'v' || j >= nd.e.length) return;
        sl = { node: nd.t === 'o' ? nd.e[j].v : nd.e[j], c: nd, i: j, up: sl };
      }
      slots.push(sl);
    });
    const empties = deleteSlots(tree, slots);
    return { text: writeTree(tree), n: slots.length, empties };
  }

  // Runs a command on a tree. Without `apply` it only counts what would change.
  // Returns { c, slots, n: existing values affected, m: new fields or items, text: the new JSON when applied }.
  function runEdit(tree, cmd, apply) {
    const c = parseCommand(cmd);
    const r = select(tree, c.segs, c.kind === 'set');
    let slots = r.slots;
    if (c.kind === 'find') return { c, slots, n: slots.length, m: 0 };
    if (slots.some((s) => !s.c) && c.kind !== 'set') throw cmdErr('root');
    if (c.kind === 'rename') slots = slots.filter((s) => s.c.t === 'o');
    const res = { c, slots, n: slots.length, m: r.pending.length };
    if (!apply || !(res.n + res.m)) return res;
    if (c.kind === 'set') {
      const changed = { f: c.value, h: 'chg' }, added = { f: c.value, h: 'add' };
      slots.forEach((sl) => {
        if (!sl.c) { tree.root = changed; return; }
        touchUp(tree, sl.up);
        if (sl.c.t === 'a') { sl.c.e[sl.i] = changed; return; }
        const x = sl.c.e[sl.i];
        if (x.kp !== undefined && x.c === undefined && x.v.p !== undefined) x.c = tree.src.slice(x.kq, x.v.p);
        x.v = changed;
      });
      r.pending.forEach((pd) => {
        touchUp(tree, pd.at);
        if (pd.append) { pd.at.node.e.push(added); return; }
        let v = c.value;
        for (let k = pd.keys.length - 1; k >= 1; k--) v = '{' + JSON.stringify(pd.keys[k]) + ':' + v + '}';
        pd.at.node.e.push({ k: pd.keys[0], v: { f: v } }); // the whole new entry is marked as added
      });
    } else if (c.kind === 'delete') {
      res.empties = deleteSlots(tree, slots);
    } else {
      slots.forEach((sl) => {
        touchUp(tree, sl.up);
        const x = sl.c.e[sl.i];
        x.k = c.name; x.kr = JSON.stringify(c.name);
      });
    }
    res.marks = [];
    res.text = writeTree(tree, res.marks);
    return res;
  }
  function slotPath(sl) {
    const parts = [];
    for (let u = sl; u && u.c; u = u.up) parts.push(u.c.t === 'o' ? u.c.e[u.i].k : u.i);
    let p = '$';
    for (let k = parts.length - 1; k >= 0; k--) p = childPath(p, parts[k]);
    return p === '$' ? p : p.replace(/^\$\.?/, '');
  }

  /* ---------- edit page ---------- */
  const EDIT_SAMPLE = beautify(JSON.stringify({
    store: 'Lisbon', updated: '2026-03-14T09:26:53Z',
    items: [
      { sku: 'KB-104', name: 'Mechanical keyboard', color: 'White', qty: 1, price: 89.99 },
      { sku: 'MS-220', name: 'Wireless mouse', color: 'Gray', qty: 2, price: 19.98 },
      { sku: 'HB-310', name: 'USB-C hub', color: 'Silver', qty: 5, price: 34.5 },
    ],
    customer: { name: 'Ana Souza', email: 'ana@example.com' },
  }), '  ');

  function initEdit() {
    const input = $('input'), cmd = $('cmd'), hint = $('cmdHint'), list = $('matchList');
    const gutter = $('inGutter'), errLine = $('errLine'), statusEl = $('status'), statusText = $('statusText');
    const copyBtn = $('copyBtn'), downloadBtn = $('downloadBtn');
    const issueEl = document.createElement('div');
    issueEl.className = 'issue'; issueEl.hidden = true;
    issueEl.setAttribute('aria-live', 'polite');
    statusEl.after(issueEl);
    const unit = () => { const v = store.get('sj-indent'); return v === 'tab' ? '\t' : ' '.repeat(+v || 2); };
    let tree = null, treeText = null, valid = false, lastError = null, pendingFix = null, undoNote = null;
    let found = [], foundAt = -1, hit = null;
    let emptyNote = null; // { after: text, paths } when a delete left objects or lists empty
    // Lines changed by the last command: green for added, yellow for changed. Cleared when the text changes.
    const marksEl = $('marks');
    let marked = null; // { text, ranges: [{ a, b, kind }] } with line numbers, sorted
    function toLines(text, marks) {
      marks.sort((x, y) => x.from - y.from);
      let pos = 0, line = 1;
      return marks.map((m) => {
        let i;
        while ((i = text.indexOf('\n', pos)) !== -1 && i < m.from) { line++; pos = i + 1; }
        let b = line;
        i = m.from;
        while ((i = text.indexOf('\n', i)) !== -1 && i < m.to) { b++; i++; }
        return { a: line, b, kind: m.kind };
      });
    }
    function renderMarks() {
      if (!marked) { marksEl.innerHTML = ''; return; }
      marksEl.style.left = gutter.offsetWidth + 'px'; // keep the line numbers readable
      const first = Math.floor((input.scrollTop - PAD) / LH) + 1, last = first + Math.ceil(input.clientHeight / LH) + 1;
      // Built as elements with .style set from script: the Content-Security-Policy blocks style="" in markup.
      const els = [];
      for (const r of marked.ranges) {
        if (r.a > last) break;
        if (r.b < first) continue;
        const a = Math.max(r.a, first - 1), b = Math.min(r.b, last);
        const d = document.createElement('div');
        d.className = 'mark-line ' + r.kind;
        d.style.top = (PAD + (a - 1) * LH - input.scrollTop) + 'px';
        d.style.height = ((b - a + 1) * LH) + 'px';
        els.push(d);
      }
      marksEl.replaceChildren(...els);
    }
    const hitLine = $('hitLine');
    const history = [];
    let hpos = 0;

    const getTree = () => {
      if (treeText !== input.value) { treeText = input.value; try { tree = parseTree(treeText); } catch (e) { tree = null; } }
      return tree;
    };
    const setHint = (kind, html) => { hint.className = 'cmd-hint' + (kind ? ' ' + kind : ''); hint.innerHTML = html; };
    const setStatus = (kind, html) => { statusEl.className = 'status' + (kind ? ' ' + kind : ''); statusText.innerHTML = html; };
    const clip = (x, n) => (x.length > n ? x.slice(0, n - 1) + '…' : x);
    const showValue = (v) => '<code>' + esc(clip(v, 60)) + '</code>';
    const errHtml = (e) => {
      const vars = {};
      Object.keys(e.vars).forEach((k) => { vars[k] = esc(String(e.vars[k])); });
      return t('edit.e.' + e.key, vars);
    };
    function placeErrLine() {
      if (!lastError) { errLine.hidden = true; return; }
      const top = PAD + (lastError.line - 1) * LH - input.scrollTop;
      errLine.hidden = top < 0 || top > input.clientHeight;
      errLine.style.top = top + 'px';
    }
    function placeHit() {
      if (!hit) { hitLine.hidden = true; return; }
      const top = PAD + (hit - 1) * LH - input.scrollTop;
      hitLine.hidden = top < 0 || top > input.clientHeight;
      hitLine.style.top = top + 'px';
    }
    function selectRange(p, q) {
      input.focus();
      input.setSelectionRange(p, q);
      const lc = lineCol(input.value, p);
      input.scrollTop = Math.max(0, (lc.line - 1) * LH - input.clientHeight / 3);
      const x = lc.col * 8.1; // approximate width of one character
      input.scrollLeft = x > input.clientWidth - 60 ? x - input.clientWidth / 3 : 0;
      placeErrLine();
      return lc.line;
    }
    // Go to one of the found values. The editor's selection isn't shown while the command box has focus,
    // so the line is also highlighted, and the hint says which match this is.
    function jumpTo(x) {
      foundAt = x;
      const nd = found[x].node;
      hit = selectRange(nd.p, nd.q);
      placeHit();
      list.querySelectorAll('li.active').forEach((li) => li.classList.remove('active'));
      const b = list.querySelector('button[data-x="' + x + '"]');
      if (b) { const li = b.closest('li'); li.classList.add('active'); li.scrollIntoView({ block: 'nearest' }); }
      setHint('ok', t('edit.at', { i: x + 1, n: found.length }));
    }
    function setText(text, note) {
      const before = input.value;
      replaceText(input, text);
      undoNote = note ? { before, after: input.value, note } : null;
      check();
    }

    function check() {
      const text = input.value;
      setGutter(gutter, countLines(text));
      $('inMeta').textContent = text ? fmtBytes(byteLength(text)) : '';
      lastError = null; placeErrLine();
      issueEl.hidden = true; issueEl.innerHTML = ''; issueEl.className = 'issue'; pendingFix = null;
      if (undoNote && undoNote.after !== text) undoNote = null;
      if (marked && marked.text !== text) marked = null;
      renderMarks();
      drafts.set('sj-edit', text.length < 1e6 ? text : '');
      valid = false;
      copyBtn.disabled = downloadBtn.disabled = !text.trim();
      if (!text.trim()) { setStatus('', t('edit.start')); preview(); return; }
      try {
        validate(text);
        valid = true;
        const one = singleValue(text);
        let msg = '<strong>' + t('valid') + '</strong> ' + (one ? t('singleValue') : t('beautifiedInfo', { lines: countLines(text), size: fmtBytes(byteLength(text)) }));
        if (undoNote) msg += ' ' + undoNote.note + '<button type="button" class="goto" data-act="undo">' + t('undo') + '</button>';
        setStatus(one ? 'warn' : 'ok', msg);
        if (emptyNote && emptyNote.after === text) {
          const n = emptyNote.paths.length;
          issueEl.className = 'issue warn';
          issueEl.innerHTML = '<h3>' + t('edit.emptyTitle', { n }) + '</h3><p>' + t('edit.emptyBody') + '</p>' +
            '<div class="issue-actions"><button type="button" class="btn small" data-act="rmEmpty">' + t('edit.emptyBtn', { n }) + '</button></div>';
          issueEl.hidden = false;
        } else emptyNote = null;
      } catch (e) {
        if (e && e.jsonError) {
          const lc = lineCol(text, e.pos);
          lastError = { pos: e.pos, line: lc.line };
          placeErrLine();
          setStatus('bad', t('statusErr', { line: N(lc.line), col: N(lc.col), msg: esc(e.msg) }));
          const d = describeIssue(text, e);
          pendingFix = d.fix;
          issueEl.innerHTML = issueHtml(text, e, d, { goto: true });
          issueEl.hidden = false;
        } else setStatus('bad', t('tooDeep'));
      }
      preview();
    }

    // Shows what the command would do, and the values its path points to.
    function preview() {
      list.innerHTML = ''; found = []; foundAt = -1; hit = null; placeHit();
      const c = cmd.value.trim();
      if (!c) { setHint('', valid ? t('edit.idle') : ''); return null; }
      if (!valid) { setHint('bad', t(input.value.trim() ? 'edit.fixFirst' : 'edit.pasteFirst')); return null; }
      const tr = getTree();
      if (!tr) { setHint('bad', t('edit.tooLarge')); return null; }
      let r;
      try { r = runEdit(tr, c, false); } catch (e) {
        setHint('bad', e && e.cmdError ? errHtml(e) : t('edit.tooLarge'));
        return null;
      }
      found = r.slots.filter((s) => s.node.p !== undefined).sort((a, b) => a.node.p - b.node.p);
      const k = r.c.kind;
      if (!(r.n + r.m)) setHint('', t('edit.noMatch'));
      else if (k === 'find') setHint('ok', t('edit.found', { n: r.n }));
      else if (k === 'set') setHint('ok', t('edit.willSet', { n: r.n + r.m, value: showValue(r.c.value) }) + (r.m ? ' ' + t('edit.newOnes', { n: r.m }) : ''));
      else if (k === 'delete') setHint('ok', t('edit.willDelete', { n: r.n }));
      else setHint('ok', t('edit.willRename', { n: r.n, name: showValue(r.c.name) }));
      const MAX = 500;
      list.innerHTML = found.slice(0, MAX).map((s, x) => {
        const nd = s.node;
        const v = nd.t === 'o' ? '{…}' : nd.t === 'a' ? '[…]' : clip(tr.src.slice(nd.p, nd.q), 60);
        return '<li><span><button type="button" data-x="' + x + '">' + esc(slotPath(s)) + '</button> <span class="meta">' + esc(v) + '</span></span></li>';
      }).join('') + (found.length > MAX ? '<li>' + t('andMore', { n: found.length - MAX }) + '</li>' : '');
      return r;
    }

    function apply() {
      const c = cmd.value.trim(), prevAt = foundAt;
      const r = preview();
      if (!r || !(r.n + r.m)) return;
      if (history[history.length - 1] !== c) history.push(c);
      hpos = history.length;
      if (r.c.kind === 'find') {
        jumpTo((prevAt + 1) % found.length);
        cmd.focus();
        return;
      }
      let res;
      try { res = runEdit(getTree(), c, true); } catch (e) { setHint('bad', t('edit.tooLarge')); return; }
      treeText = null; // the tree was changed; read the new text next time
      const k = r.c.kind;
      const note = k === 'set' ? t('edit.didSet', { n: res.n + res.m }) + (res.m ? ' ' + t('edit.newOnes', { n: res.m }) : '')
        : t(k === 'delete' ? 'edit.didDelete' : 'edit.didRename', { n: res.n });
      emptyNote = res.empties && res.empties.length ? { after: res.text, paths: res.empties } : null;
      const ranges = toLines(res.text, res.marks);
      marked = ranges.length ? { text: res.text, ranges } : null;
      setText(res.text, note);
      if (marked) {
        input.scrollTop = Math.max(0, (ranges[0].a - 1) * LH - input.clientHeight / 3);
        renderMarks();
      }
      cmd.focus();
    }

    const scheduleCheck = debounce(check, () => (input.value.length > 1e6 ? 400 : 150));
    const schedulePreview = debounce(preview, () => (input.value.length > 1e6 ? 250 : 60));
    input.addEventListener('input', scheduleCheck);
    input.addEventListener('scroll', () => { gutter.scrollTop = input.scrollTop; placeErrLine(); placeHit(); renderMarks(); });
    enableTabKey(input, unit);
    // Enter starts the new line with the same indentation as the current one.
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || composing(e)) return;
      const v = input.value, pos = input.selectionStart;
      const ls = v.lastIndexOf('\n', pos - 1) + 1;
      const indent = /^[ \t]*/.exec(v.slice(ls, pos))[0];
      if (!indent) return;
      e.preventDefault();
      let ok = false;
      try { ok = document.execCommand('insertText', false, '\n' + indent); } catch (err) { /* not supported */ }
      if (!ok) {
        input.setRangeText('\n' + indent, input.selectionStart, input.selectionEnd, 'end');
        input.dispatchEvent(new Event('input'));
      }
    });
    cmd.addEventListener('input', schedulePreview);
    cmd.addEventListener('keydown', (e) => {
      if (composing(e)) return;
      if (e.key === 'Enter') { e.preventDefault(); apply(); }
      else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && history.length) {
        e.preventDefault();
        hpos = Math.max(0, Math.min(history.length, hpos + (e.key === 'ArrowUp' ? -1 : 1)));
        cmd.value = history[hpos] || '';
        preview();
      }
    });
    $('applyBtn').addEventListener('click', apply);
    list.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-x]');
      if (b) jumpTo(+b.dataset.x);
    });
    document.querySelectorAll('.cmd-ex').forEach((b) => b.addEventListener('click', () => {
      if (!input.value.trim()) input.value = EDIT_SAMPLE;
      cmd.value = b.dataset.cmd;
      check();
      cmd.focus();
    }));
    issueEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-act]');
      if (!b) return;
      if (b.dataset.act === 'goto' && lastError) selectRange(lastError.pos, Math.min(lastError.pos + 1, input.value.length));
      else if (b.dataset.act === 'fix' && pendingFix) setText(pendingFix.text, t('autoFixDone', { summary: esc(fixSummary(pendingFix.fixes)) }));
      else if (b.dataset.act === 'rmEmpty' && emptyNote) {
        // Removing them can empty their parent list in turn; that is reported the same way.
        const r = removeAt(input.value, emptyNote.paths);
        emptyNote = r.empties.length ? { after: r.text, paths: r.empties } : null;
        setText(r.text, t('edit.didRemoveEmpty', { n: r.n }));
      }
    });
    statusEl.addEventListener('click', (e) => {
      if (!e.target.closest('button[data-act="undo"]') || !undoNote) return;
      const before = undoNote.before;
      undoNote = null;
      replaceText(input, before);
      check();
    });
    $('beautifyBtn').addEventListener('click', () => { if (valid) setText(beautify(input.value, unit())); else check(); });
    $('minifyBtn').addEventListener('click', () => { if (valid) setText(minify(input.value)); else check(); });
    $('sampleBtn').addEventListener('click', () => { input.value = EDIT_SAMPLE; undoNote = null; check(); });
    $('clearBtn').addEventListener('click', () => { input.value = ''; undoNote = null; check(); input.focus(); });
    $('fileInput').addEventListener('change', (e) => { readFileInto(e.target.files[0], input, check); e.target.value = ''; });
    attachDrop(input, check);
    copyBtn.addEventListener('click', async () => { toast(t((await copyText(input.value)) ? 'copied' : 'copyFail')); });
    downloadBtn.addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([input.value], { type: 'application/json' }));
      a.download = 'edited.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });

    input.value = drafts.get('sj-edit') || '';
    check();
  }

  /* ---------- JWT decoder ----------
   * Reads a JSON Web Token's header and payload (base64url-encoded JSON). It doesn't check the signature,
   * and the token is never stored, not even for this tab: tokens are passwords. */
  function fromBase64url(s) {
    if (!/^[A-Za-z0-9_-]*={0,2}$/.test(s)) return null;
    s = s.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');
    if (s.length % 4 === 1) return null;
    try {
      const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
      return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    } catch (e) { return undefined; } // undefined: decoded, but not UTF-8 text
  }
  // Token text -> { header, payload, signature, alg } or { error: { key, part?, vars? } }.
  // header/payload: { text (pretty JSON or plain text), value (parsed, or null), json (bool) }.
  function decodeJwt(raw) {
    let s = raw.trim().replace(/^bearer\s+/i, '').replace(/^(["'])(.*)\1$/s, '$2').replace(/\s+/g, '');
    if (!s) return { empty: true };
    const parts = s.split('.');
    if (parts.length === 5) return { error: { key: 'jwe' } };
    if (parts.length !== 3) return { error: { key: 'parts', vars: { n: parts.length } } };
    const read = (seg, part) => {
      const text = fromBase64url(seg);
      if (text === null) return { error: { key: 'b64', part } };
      if (text === undefined) return { error: { key: 'utf8', part } };
      try { validate(text); } catch (e) {
        if (part === 'header') return { error: { key: 'json', part, vars: { msg: esc(e && e.msg ? e.msg : '') } } };
        return { text, value: null, json: false };
      }
      return { text: beautify(text, '  '), value: JSON.parse(text), json: true };
    };
    const header = read(parts[0], 'header');
    if (header.error) return header;
    if (!isObj(header.value)) return { error: { key: 'notObject', part: 'header' } };
    const payload = read(parts[1], 'payload');
    if (payload.error) return payload;
    if (parts[2] && !/^[A-Za-z0-9_-]+={0,2}$/.test(parts[2])) return { error: { key: 'b64', part: 'signature' } };
    return { header, payload, signature: parts[2], alg: typeof header.value.alg === 'string' ? header.value.alg : '' };
  }

  const JWT_TIMES = ['exp', 'nbf', 'iat', 'auth_time'];
  const JWT_CLAIMS = ['iss', 'sub', 'aud', 'exp', 'nbf', 'iat', 'jti'];
  const JWT_SAMPLE_SIG = 'kR3v1Yx9_Qm2sTzP0aLwH7uD4nE6cJ8bVfG5iO1yXqU';
  function initJwt() {
    const input = $('token'), out = $('jwtOut');
    const statusEl = $('status'), statusText = $('statusText');
    const setStatus = (kind, html) => { statusEl.className = 'status' + (kind ? ' ' + kind : ''); statusText.innerHTML = html; };
    const J = (key, vars) => t('jwt.' + key, vars);
    const dtf = new Intl.DateTimeFormat(LANG, { dateStyle: 'medium', timeStyle: 'long' });
    const rtf = new Intl.RelativeTimeFormat(LANG, { numeric: 'auto' });
    const relTime = (sec) => {
      const d = sec - Date.now() / 1000, a = Math.abs(d);
      const [unit, size] = a < 60 ? ['second', 1] : a < 3600 ? ['minute', 60] : a < 86400 ? ['hour', 3600] : a < 2592000 ? ['day', 86400] : a < 31536000 ? ['month', 2592000] : ['year', 31536000];
      return rtf.format(Math.round(d / size), unit);
    };
    const when = (sec) => esc(dtf.format(new Date(sec * 1000))) + ' (' + esc(relTime(sec)) + ')';
    const isTime = (v) => typeof v === 'number' && isFinite(v) && v > 0 && v < 1e11;
    let copies = {};

    function part(name, label, body, extra) {
      return '<section class="jwt-part jwt-' + name + '"><div class="jwt-head"><span class="jwt-title">' + label + '</span>' +
        (extra || '') + (copies[name] !== undefined ? '<button type="button" class="btn small ghost" data-copy="' + name + '">' + esc(J('copy')) + '</button>' : '') +
        '</div>' + body + '</section>';
    }
    function claimsTable(v) {
      const rows = JWT_CLAIMS.filter((k) => v[k] !== undefined).map((k) => {
        const val = v[k];
        const shown = isTime(val) ? when(val) : esc(typeof val === 'string' ? val : JSON.stringify(val));
        return '<tr><th scope="row"><code>' + k + '</code> ' + esc(J('c.' + k)) + '</th><td>' + shown + '</td></tr>';
      });
      return rows.length ? '<table class="claims"><tbody>' + rows.join('') + '</tbody></table>' : '';
    }

    function run() {
      const raw = input.value;
      const r = raw.length > 2e5 ? { error: { key: 'tooLarge' } } : decodeJwt(raw);
      copies = {};
      if (r.empty) { out.innerHTML = '<p class="jwt-empty">' + esc(J('emptyOut')) + '</p>'; setStatus('', J('start')); return; }
      if (r.error) {
        out.innerHTML = '<p class="jwt-empty">' + esc(J('emptyOut')) + '</p>';
        const msg = J('e.' + r.error.key, r.error.vars);
        setStatus('bad', r.error.part ? t('labelTitle', { label: '<strong>' + esc(J(r.error.part)) + '</strong>', title: msg }) : msg);
        return;
      }
      copies = { header: r.header.text, payload: r.payload.text };
      const code = (p) => '<pre class="jwt-code">' + (p.json ? highlight(p.text) : esc(p.text)) + '</pre>';
      const alg = r.alg ? '<span class="meta">' + esc(r.alg) + '</span>' : '';
      const unsigned = !r.signature || r.alg.toLowerCase() === 'none';
      let html = part('header', esc(J('header')), code(r.header), alg);
      html += part('payload', esc(J('payload')), (r.payload.json ? '' : '<p class="jwt-note">' + esc(J('notJson')) + '</p>') + code(r.payload) + (r.payload.json && isObj(r.payload.value) ? claimsTable(r.payload.value) : ''));
      html += part('signature', esc(J('signature')), unsigned ? '<p class="jwt-note warn">' + esc(J('unsigned')) + '</p>'
        : '<pre class="jwt-code jwt-sig">' + esc(r.signature) + '</pre><p class="jwt-note">' + esc(J('notVerified')) + '</p>');
      out.innerHTML = html;

      // Status: the token's time window, judged by this device's clock.
      const v = r.payload.json && isObj(r.payload.value) ? r.payload.value : {};
      const now = Date.now() / 1000;
      const bits = ['<strong>' + esc(J('decoded')) + '</strong>'];
      let kind = 'ok';
      if (isTime(v.nbf) && v.nbf > now) { bits.push(J('notYet', { date: when(v.nbf) })); kind = 'warn'; }
      if (isTime(v.exp)) {
        if (v.exp <= now) { bits.push(J('expired', { date: when(v.exp) })); kind = 'bad'; }
        else bits.push(J('expires', { date: when(v.exp) }));
      } else if (r.payload.json) bits.push(esc(J('noExp')));
      if (unsigned) { bits.push(esc(J('unsignedShort'))); if (kind === 'ok') kind = 'warn'; }
      setStatus(kind, bits.join(' '));
    }

    out.addEventListener('click', async (e) => {
      const b = e.target.closest('button[data-copy]');
      if (b && copies[b.dataset.copy] !== undefined) toast(t((await copyText(copies[b.dataset.copy])) ? 'copied' : 'copyFail'));
    });
    input.addEventListener('input', run);
    $('jwtSampleBtn').addEventListener('click', () => {
      const enc = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
      const now = Math.floor(Date.now() / 1000);
      input.value = enc({ alg: 'HS256', typ: 'JWT' }) + '.' + enc({
        iss: 'https://auth.example.com', sub: 'user-4821', aud: 'api.example.com', name: 'Ana Souza', email: 'ana@example.com',
        roles: ['admin', 'billing'], iat: now - 600, exp: now + 3000, jti: 'a1b2c3d4',
      }) + '.' + JWT_SAMPLE_SIG;
      run();
    });
    $('jwtClearBtn').addEventListener('click', () => { input.value = ''; run(); input.focus(); });
    run();
  }

  /* ---------- JSON <-> CSV ----------
   * JSON to CSV: a list of objects becomes one row per object. Nested objects become columns named with
   * dots (customer.name), and a list inside a row is written as JSON text in one cell. Values are read from
   * the text, so numbers are copied exactly as written.
   * CSV to JSON: the first row names the fields, and a.b columns become nested objects again. With "detect
   * numbers", cells that are JSON numbers, true/false/null or JSON lists/objects become those values;
   * everything else (also 007 or +351...) stays text. */
  const CSV_DELIMS = [',', ';', '\t', '|'];
  const csvErr = (key, vars) => ({ csvError: true, key, vars: vars || {} });
  const csvCell = (s, d) => (s.indexOf(d) >= 0 || /["\r\n]/.test(s) || /^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);

  function jsonToCsv(text, delim) {
    const d = CSV_DELIMS.includes(delim) ? delim : ',';
    const tree = parseTree(text), src = tree.src, root = tree.root;
    const raw = (nd) => src.slice(nd.p, nd.q);
    const cell = (nd) => {
      if (nd.t !== 'v') return minify(raw(nd));
      const r = raw(nd);
      return r[0] === '"' ? JSON.parse(r) : r === 'null' ? '' : r;
    };
    let list, from = null;
    if (root.t === 'a') list = root.e;
    else if (root.t === 'o') {
      // An API response such as {"data": [...], "total": 2}: convert its longest list of objects.
      let best = null;
      for (const x of root.e) {
        if (x.v.t === 'a' && x.v.e.length && x.v.e.every((nd) => nd.t === 'o') && (!best || x.v.e.length > best.v.e.length)) best = x;
      }
      if (best) { list = best.v.e; from = best.k; } else list = [root];
    } else throw csvErr('notTable');
    if (!list.length) throw csvErr('emptyList');

    const lines = [];
    if (list.every((nd) => nd.t === 'a')) { // a list of lists is already rows
      for (const nd of list) lines.push(nd.e.map((c) => csvCell(cell(c), d)).join(d));
      return { csv: lines.join('\n'), rows: list.length, cols: Math.max(...list.map((nd) => nd.e.length)), from };
    }
    const cols = new Map(); // column name -> first appearance
    const put = (row, name, value) => { if (!cols.has(name)) cols.set(name, cols.size); row.set(name, value); };
    const flat = (nd, prefix, row) => {
      for (const x of nd.e) {
        if (x.v.t === 'o' && x.v.e.length) flat(x.v, prefix + x.k + '.', row);
        else put(row, prefix + x.k, cell(x.v));
      }
    };
    const rows = list.map((nd) => {
      const row = new Map();
      if (nd.t === 'o') flat(nd, '', row); else put(row, 'value', cell(nd));
      return row;
    });
    const names = [...cols.keys()];
    if (!names.length) throw csvErr('noFields');
    lines.push(names.map((c) => csvCell(c, d)).join(d));
    for (const row of rows) lines.push(names.map((c) => csvCell(row.has(c) ? row.get(c) : '', d)).join(d));
    return { csv: lines.join('\n'), rows: rows.length, cols: names.length, from };
  }

  // The delimiter used most in the first line (outside quotes); a comma when there is none.
  function detectDelim(s) {
    const first = s.slice(0, 20000).split(/\r?\n|\r/).find((l) => l.trim()) || '';
    const bare = first.replace(/"(?:[^"]|"")*"/g, '');
    let best = ',', most = 0;
    for (const d of CSV_DELIMS) {
      const n = bare.split(d).length - 1;
      if (n > most) { most = n; best = d; }
    }
    return best;
  }

  function parseCsv(text, delim) {
    const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
    const d = CSV_DELIMS.includes(delim) ? delim : detectDelim(s);
    const rows = [], n = s.length;
    let row = [], cell = '', quoted = false, wasQuoted = false, line = 1, openLine = 1;
    for (let i = 0; i < n; i++) {
      const c = s[i];
      if (quoted) {
        if (c === '"') {
          if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
        } else {
          if (c === '\n' || (c === '\r' && s[i + 1] !== '\n')) line++;
          cell += c;
        }
      } else if (c === '"' && cell === '' && !wasQuoted) { quoted = wasQuoted = true; openLine = line; }
      else if (c === d) { row.push(cell); cell = ''; wasQuoted = false; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && s[i + 1] === '\n') i++;
        row.push(cell); rows.push(row);
        row = []; cell = ''; wasQuoted = false; line++;
      } else cell += c;
    }
    if (quoted) throw csvErr('unclosed', { line: openLine });
    if (cell !== '' || wasQuoted || row.length) { row.push(cell); rows.push(row); }
    return { rows: rows.filter((r) => r.length > 1 || r[0] !== ''), delim: d };
  }

  const CSV_NUM = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
  function csvToJson(text, opts) {
    const o = opts || {};
    const { rows, delim } = parseCsv(text, o.delim);
    if (!rows.length) throw csvErr('emptyCsv');
    const width = Math.max(...rows.map((r) => r.length));
    const head = [], used = new Set();
    for (let k = 0; k < width; k++) {
      const base = (rows[0][k] || '').trim() || 'column' + (k + 1);
      let name = base;
      for (let m = 2; used.has(name); m++) name = base + '_' + m;
      used.add(name); head.push(name);
    }
    // "a.b" columns become {"a": {"b": ...}}, unless that clashes with a column named "a".
    const paths = head.map((h) => (o.nest !== false && /^[^.]+(?:\.[^.]+)+$/.test(h) ? h.split('.') : [h]));
    const leaves = new Set(paths.map((p) => p.join('\u0000')));
    paths.forEach((p, k) => {
      for (let j = 1; j < p.length; j++) if (leaves.has(p.slice(0, j).join('\u0000'))) { paths[k] = [head[k]]; break; }
    });
    const shape = new Map();
    paths.forEach((p, k) => {
      let m = shape;
      for (let j = 0; j < p.length - 1; j++) {
        if (!(m.get(p[j]) instanceof Map)) m.set(p[j], new Map());
        m = m.get(p[j]);
      }
      m.set(p[p.length - 1], k);
    });
    const val = (s) => {
      if (o.types) {
        if (CSV_NUM.test(s) || s === 'true' || s === 'false' || s === 'null') return s;
        if (/^\s*[[{]/.test(s)) { try { validate(s); return minify(s); } catch (e) { /* not JSON: keep the text */ } }
      }
      return JSON.stringify(s);
    };
    const emit = (m, r) => '{' + [...m].map(([k, v]) => JSON.stringify(k) + ':' + (v instanceof Map ? emit(v, r) : val(r[v] ?? ''))).join(',') + '}';
    const json = beautify('[' + rows.slice(1).map((r) => emit(shape, r)).join(',') + ']', '  ');
    return { json, rows: rows.length - 1, cols: width, delim };
  }

  const CSV_SAMPLE_JSON = '[{"id":"ORD-20481","date":"2026-03-14","customer":{"name":"Ana Souza","country":"PT"},"total":129.95,"paid":true,"tags":["vip","newsletter"]},' +
    '{"id":"ORD-20482","date":"2026-03-15","customer":{"name":"Lukas Weber","country":"DE"},"total":42.5,"paid":false,"tags":[]},' +
    '{"id":"ORD-20483","date":"2026-03-15","customer":{"name":"Chen, Wei","country":"SG"},"total":1049,"paid":true,"tags":["b2b"],"note":"Leave at \\"reception\\""}]';
  const CSV_SAMPLE_CSV = 'id,name,email,plan,seats,active,address.city,address.country\n' +
    '1001,Ana Souza,ana@example.com,Pro,5,true,Lisbon,PT\n' +
    '1002,Lukas Weber,lukas@example.com,Free,1,false,Berlin,DE\n' +
    '1003,"Chen, Wei",chen@example.com,Team,25,true,Singapore,SG\n' +
    '1004,Marie Dubois,marie@example.com,Pro,3,true,"Lyon, Rhône",FR';

  function initCsv() {
    const input = $('input'), output = $('output'), inGutter = $('inGutter'), outGutter = $('outGutter'), errLine = $('errLine');
    const statusEl = $('status'), statusText = $('statusText'), delimSel = $('delim'), types = $('csvTypes');
    const copyBtn = $('copyBtn'), downloadBtn = $('downloadBtn'), toCsvBtn = $('toCsvBtn'), toJsonBtn = $('toJsonBtn');
    const autoOpt = delimSel.querySelector('option[value="auto"]');
    const issueEl = document.createElement('div');
    issueEl.className = 'issue'; issueEl.hidden = true;
    issueEl.setAttribute('aria-live', 'polite');
    statusEl.after(issueEl);
    const DELIM = { ',': ',', ';': ';', tab: '\t', '|': '|', auto: 'auto' };
    const NAME = { ',': 'dComma', ';': 'dSemicolon', '\t': 'dTab', '|': 'dPipe' };
    let dir = store.get('sj-csv-dir') === 'json' ? 'json' : 'csv'; // what the input is converted to
    let lastOutput = '', lastError = null, pendingFix = null;
    const draftKey = () => (dir === 'csv' ? 'sj-csvjson' : 'sj-csv');

    const setStatus = (kind, html) => { statusEl.className = 'status' + (kind ? ' ' + kind : ''); statusText.innerHTML = html; };
    const hideIssue = () => { issueEl.hidden = true; issueEl.innerHTML = ''; pendingFix = null; };
    function placeErrLine() {
      if (!lastError) { errLine.hidden = true; return; }
      const top = PAD + (lastError.line - 1) * LH - input.scrollTop;
      errLine.hidden = top < 0 || top > input.clientHeight;
      errLine.style.top = top + 'px';
    }
    function goToError() {
      if (!lastError) return;
      input.focus();
      if (lastError.pos !== undefined) input.setSelectionRange(lastError.pos, Math.min(lastError.pos + 1, input.value.length));
      input.scrollTop = Math.max(0, (lastError.line - 1) * LH - input.clientHeight / 3);
      placeErrLine();
    }
    function clearOutput() {
      lastOutput = ''; output.textContent = ''; setGutter(outGutter, 1);
      copyBtn.disabled = downloadBtn.disabled = true;
    }
    function show(out) {
      lastOutput = out;
      if (dir === 'json' && out.length < 3e6) output.innerHTML = highlight(out); else output.textContent = out;
      setGutter(outGutter, countLines(out));
      output.scrollTop = 0; outGutter.scrollTop = 0;
      copyBtn.disabled = downloadBtn.disabled = false;
    }

    function run() {
      const text = input.value;
      setGutter(inGutter, countLines(text));
      $('inMeta').textContent = text ? fmtBytes(byteLength(text)) : '';
      lastError = null; placeErrLine(); hideIssue();
      drafts.set(draftKey(), text.length < 1e6 ? text : '');
      if (!text.trim()) { clearOutput(); setStatus('', t(dir === 'csv' ? 'csv.start' : 'csv.startCsv')); return; }
      const d = DELIM[delimSel.value] || ',';
      try {
        if (dir === 'csv') {
          try { validate(text); } catch (e) {
            clearOutput();
            if (!e || !e.jsonError) { setStatus('bad', t('tooDeep')); return; }
            const lc = lineCol(text, e.pos);
            lastError = { pos: e.pos, line: lc.line };
            placeErrLine();
            setStatus('bad', t('statusErr', { line: N(lc.line), col: N(lc.col), msg: esc(e.msg) }));
            const di = describeIssue(text, e);
            pendingFix = di.fix;
            issueEl.className = 'issue';
            issueEl.innerHTML = issueHtml(text, e, di, { goto: true });
            issueEl.hidden = false;
            return;
          }
          const r = jsonToCsv(text, d);
          show(r.csv);
          setStatus('ok', '<strong>' + t('valid') + '</strong> ' + t('csv.toCsvDone', { rows: r.rows, cols: r.cols }) +
            (r.from !== null ? ' ' + t('csv.from', { key: esc(r.from) }) : ''));
        } else {
          const r = csvToJson(text, { delim: d, types: types.checked });
          show(r.json);
          if (r.rows) setStatus('ok', t('csv.toJsonDone', { rows: r.rows, cols: r.cols, delim: t('csv.' + NAME[r.delim]) }));
          else setStatus('warn', t('csv.headerOnly'));
        }
      } catch (e) {
        clearOutput();
        if (e && e.csvError) {
          if (e.vars.line) { lastError = { line: e.vars.line }; placeErrLine(); }
          setStatus('bad', t('csv.e.' + e.key, e.vars));
        } else setStatus('bad', t('csv.e.failed'));
      }
    }
    const schedule = debounce(run, () => (input.value.length > 1e6 ? 400 : 120));

    function setDir(next, carry) {
      // Switching after a conversion carries the result over, so JSON -> CSV -> JSON is two clicks.
      const carried = carry && lastOutput ? lastOutput : null;
      dir = next;
      store.set('sj-csv-dir', dir);
      toCsvBtn.setAttribute('aria-checked', String(dir === 'csv'));
      toJsonBtn.setAttribute('aria-checked', String(dir === 'json'));
      $('inLabel').textContent = dir === 'csv' ? 'JSON' : 'CSV';
      $('outLabel').textContent = dir === 'csv' ? 'CSV' : 'JSON';
      input.placeholder = dir === 'csv' ? input.dataset.phJson : input.dataset.phCsv;
      if (dir === 'csv') autoOpt.remove(); else if (!autoOpt.parentNode) delimSel.prepend(autoOpt);
      const saved = store.get(dir === 'csv' ? 'sj-csv-out' : 'sj-csv-in');
      delimSel.value = saved && DELIM[saved] && !(dir === 'csv' && saved === 'auto') ? saved : dir === 'csv' ? ',' : 'auto';
      $('typesWrap').hidden = dir === 'csv';
      input.value = carried !== null ? carried : drafts.get(draftKey()) || '';
      input.scrollTop = 0;
      run();
    }

    input.addEventListener('input', schedule);
    input.addEventListener('scroll', () => { inGutter.scrollTop = input.scrollTop; placeErrLine(); });
    output.addEventListener('scroll', () => { outGutter.scrollTop = output.scrollTop; });
    enableTabKey(input, () => (dir === 'csv' ? '  ' : '\t'));
    toCsvBtn.addEventListener('click', () => { if (dir !== 'csv') setDir('csv', true); });
    toJsonBtn.addEventListener('click', () => { if (dir !== 'json') setDir('json', true); });
    delimSel.addEventListener('change', () => { store.set(dir === 'csv' ? 'sj-csv-out' : 'sj-csv-in', delimSel.value); run(); });
    types.addEventListener('change', () => { store.set('sj-csv-types', types.checked ? '' : '0'); run(); });
    issueEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      if (btn.dataset.act === 'goto') goToError();
      else if (btn.dataset.act === 'fix' && pendingFix) { replaceText(input, pendingFix.text); toast(t('fixedToast')); run(); }
    });
    copyBtn.addEventListener('click', async () => { toast(t((await copyText(lastOutput)) ? 'copied' : 'copyFail')); });
    downloadBtn.addEventListener('click', () => {
      // The byte order mark makes Excel read the CSV as UTF-8, so accents and other scripts show correctly.
      const blob = dir === 'csv' ? new Blob(['﻿' + lastOutput], { type: 'text/csv;charset=utf-8' }) : new Blob([lastOutput], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = dir === 'csv' ? 'data.csv' : 'data.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    $('clearBtn').addEventListener('click', () => { input.value = ''; run(); input.focus(); });
    $('sampleBtn').addEventListener('click', () => { input.value = dir === 'csv' ? beautify(CSV_SAMPLE_JSON, '  ') : CSV_SAMPLE_CSV; run(); });
    $('fileInput').addEventListener('change', (e) => { readFileInto(e.target.files[0], input, run); e.target.value = ''; });
    attachDrop(input, run);

    types.checked = store.get('sj-csv-types') !== '0';
    setDir(dir, false);
  }

  /* ---------- JSON <-> YAML ----------
   * JSON to YAML is written here from the exact tree, so numbers and key order stay exactly as in the JSON.
   * Text is left unquoted only when no YAML reader could take it for anything else (a number, true/false,
   * null, a date, yes/no...); otherwise it gets JSON-style double quotes, which YAML reads the same way.
   * Text with line breaks becomes a | block.
   * YAML to JSON reads the YAML with js-yaml (src/vendor/js-yaml.js, loaded only on that page) in YAML 1.2.
   * Numbers are kept as written (never rounded), dates stay text, << merge keys are applied, and custom
   * tags such as !Ref are dropped while their values are kept. Several documents (---) become a list. */
  const yamlErr = (key, vars) => ({ yamlError: true, key, vars: vars || {} });
  const YAML_WORD = /^(?:y|n|yes|no|on|off|true|false|null|~)$/i;
  const YAML_PLAIN = /^[\p{L}_(/][\p{L}\p{M}\p{N} _.\/@()+,:#'-]*$/u;
  function yamlStr(s) {
    if (YAML_PLAIN.test(s) && !YAML_WORD.test(s) && !/ $|:$|: | #/.test(s)) return s;
    return JSON.stringify(s);
  }
  // Text with line breaks as a | block, or null when quotes are safer (leading spaces, trailing spaces on a
  // line, control characters).
  function yamlBlock(s, pad) {
    if (s.indexOf('\n') < 0 || /[\r\t\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029\ufeff]/.test(s)) return null;
    const core = s.replace(/\n+$/, ''), trail = s.length - core.length;
    const lines = core.split('\n');
    const first = lines.find((l) => l !== '');
    if (first === undefined || first[0] === ' ' || lines.some((l) => / $/.test(l))) return null;
    const head = trail === 0 ? '|-' : trail === 1 ? '|' : '|+';
    const body = lines.map((l) => (l ? pad + l : ''));
    for (let k = 1; k < trail; k++) body.push('');
    return [head, ...body];
  }

  function jsonToYaml(text, indent) {
    const SP = ' '.repeat(indent === 4 ? 4 : 2);
    const tree = parseTree(text), src = tree.src;
    // Like JSON.parse, a key that appears twice keeps its last value.
    const entries = (nd) => {
      const last = new Map();
      nd.e.forEach((x, k) => last.set(x.k, k));
      return nd.e.filter((x, k) => last.get(x.k) === k);
    };
    // The value after "key:" or "-": [rest of that line, ...more lines].
    function value(nd, pad) {
      if (nd.t === 'o') return nd.e.length ? ['', ...mapLines(nd, pad + SP)] : [' {}'];
      if (nd.t === 'a') return nd.e.length ? ['', ...seqLines(nd, pad + SP)] : [' []'];
      const r = src.slice(nd.p, nd.q);
      if (r[0] !== '"') return [' ' + r]; // number, true, false, null: exactly as written
      const s = JSON.parse(r);
      const b = yamlBlock(s, pad + SP);
      return b ? [' ' + b[0], ...b.slice(1)] : [' ' + yamlStr(s)];
    }
    function mapLines(nd, pad) {
      const lines = [];
      for (const x of entries(nd)) {
        const v = value(x.v, pad);
        lines.push(pad + yamlStr(x.k) + ':' + v[0], ...v.slice(1));
      }
      return lines;
    }
    function seqLines(nd, pad) {
      const lines = [];
      for (const c of nd.e) {
        if ((c.t === 'o' || c.t === 'a') && c.e.length) {
          // A list item that is an object or a list starts on the "- " line.
          const inner = c.t === 'o' ? mapLines(c, pad + '  ') : seqLines(c, pad + '  ');
          lines.push(pad + '- ' + inner[0].slice(pad.length + 2), ...inner.slice(1));
        } else {
          const v = value(c, pad);
          lines.push(pad + '-' + v[0], ...v.slice(1));
        }
      }
      return lines;
    }
    const root = tree.root;
    let lines;
    if (root.t === 'o' && root.e.length) lines = mapLines(root, '');
    else if (root.t === 'a' && root.e.length) lines = seqLines(root, '');
    else { const v = value(root, ''); lines = [v[0].slice(1), ...v.slice(1)]; }
    return { yaml: lines.join('\n') + '\n', lines: lines.length };
  }

  // A YAML number, kept as the text of the JSON number it becomes. The tag lets js-yaml use it as a key.
  function YamlNum(s) { this.s = s; }
  YamlNum.prototype.toString = function () { return this.s; };
  Object.defineProperty(YamlNum.prototype, Symbol.toStringTag, { value: 'YamlNumber' });
  let yamlSchema = null, yamlTags = 0;
  function getYamlSchema() {
    if (yamlSchema) return yamlSchema;
    const Y = window.jsyaml, T = Y.types;
    const exactInt = new Y.Type('tag:yaml.org,2002:int', {
      kind: 'scalar', resolve: T.int.resolve,
      construct(data) {
        let s = data.replace(/_/g, ''), sign = '';
        if (s[0] === '-' || s[0] === '+') { if (s[0] === '-') sign = '-'; s = s.slice(1); }
        s = /^0[xob]/i.test(s) ? BigInt(s.toLowerCase()).toString() : s.replace(/^0+(?=\d)/, '');
        return new YamlNum(sign + s);
      },
    });
    const exactFloat = new Y.Type('tag:yaml.org,2002:float', {
      kind: 'scalar', resolve: T.float.resolve,
      construct(data) {
        let s = data.replace(/_/g, '').toLowerCase(), sign = '';
        if (s[0] === '-' || s[0] === '+') { if (s[0] === '-') sign = '-'; s = s.slice(1); }
        const m = /^(\d*)(?:\.(\d*))?(e[-+]?\d+)?$/.exec(s);
        if (!m) return data; // .inf and .nan have no JSON number: kept as text
        const int = (m[1] || '0').replace(/^0+(?=\d)/, ''), frac = m[2] || '';
        return new YamlNum(sign + int + (frac ? '.' + frac : '') + (m[3] || ''));
      },
    });
    const anyTag = (kind) => new Y.Type('!', { kind, multi: true, resolve: () => true, construct: (data) => { yamlTags++; return data; } });
    yamlSchema = Y.FAILSAFE_SCHEMA.extend({
      implicit: [T.null, T.bool, exactInt, exactFloat, T.merge],
      explicit: [anyTag('scalar'), anyTag('sequence'), anyTag('mapping')],
    });
    return yamlSchema;
  }
  const YAML_REASONS = [
    [/^duplicated mapping key/, 'dupKey'], [/^bad indentation/, 'indent'], [/^tab characters/, 'tabs'],
    [/within a (double|single) quoted scalar/, 'unclosed'], [/within a flow collection|missed comma between flow/, 'flow'],
    [/^unknown tag/, 'tag'], [/^end of the stream or a document separator is expected|a multiline key may not be an implicit key|a colon is missed/, 'structure'],
  ];

  function yamlToJson(text, indent) {
    const Y = window.jsyaml;
    const docs = [];
    yamlTags = 0;
    try {
      Y.loadAll(text, (d) => docs.push(d), { schema: getYamlSchema() });
    } catch (e) {
      // js-yaml reads nested lists and maps recursively: very deep nesting runs out of stack.
      if (e && e.name === 'RangeError') throw yamlErr('failed');
      if (!e || e.name !== 'YAMLException') throw e;
      const reason = String(e.reason || '');
      const hit = YAML_REASONS.find(([re]) => re.test(reason));
      const mark = e.mark || {};
      const lineText = text.split(/\r?\n|\r/)[mark.line || 0] || '';
      if (/^ *\t/.test(lineText) && !(hit && hit[1] === 'dupKey')) throw yamlErr('syntax', { line: (mark.line || 0) + 1, col: 1, pos: mark.position, kind: 'tabs', reason });
      throw yamlErr('syntax', { line: (mark.line || 0) + 1, col: (mark.column || 0) + 1, pos: mark.position, kind: hit ? hit[1] : null, reason });
    }
    if (!docs.length || (docs.length === 1 && docs[0] == null && !/^[ \t]*[^#\s]/m.test(text))) throw yamlErr('empty');
    // Aliases (*name) can repeat a large part many times over, or point back into themselves.
    // An alias is the same object again, so measure() works out each object's output size and depth
    // once and reuses it: a few hundred bytes that would expand to gigabytes are rejected at once,
    // before any text is built (building it first froze the page for seconds).
    const MAX_SIZE = 5e7, MAX_DEPTH = 2000;
    const measured = new Map(); // object -> { size, height }
    const stack = new Set();
    function measure(v, depth) {
      if (v === null || v === undefined) return { size: 4, height: 0 };
      if (v instanceof YamlNum) return { size: v.s.length, height: 0 };
      if (typeof v === 'string') return { size: JSON.stringify(v).length, height: 0 };
      if (typeof v === 'boolean') return { size: 5, height: 0 };
      if (typeof v !== 'object') return { size: 0, height: 0 };
      const known = measured.get(v);
      if (known) {
        if (depth + known.height > MAX_DEPTH) throw yamlErr('failed');
        return known;
      }
      if (stack.has(v)) throw yamlErr('cycle');
      if (depth > MAX_DEPTH) throw yamlErr('failed');
      stack.add(v);
      let size = 0, height = 0;
      const add = (m) => { size += m.size; if (size > MAX_SIZE) throw yamlErr('tooLarge'); if (m.height + 1 > height) height = m.height + 1; };
      if (Array.isArray(v)) for (const x of v) add(measure(x, depth + 1));
      else for (const k of Object.keys(v)) { size += JSON.stringify(k).length + 2; add(measure(v[k], depth + 1)); }
      stack.delete(v);
      const m = { size, height };
      measured.set(v, m);
      return m;
    }
    function ser(v) {
      if (v === null || v === undefined) return 'null';
      if (v instanceof YamlNum) return v.s;
      if (typeof v === 'string') return JSON.stringify(v);
      if (typeof v === 'boolean') return String(v);
      if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'null';
      if (typeof v !== 'object') return JSON.stringify(String(v));
      if (Array.isArray(v)) return '[' + v.map(ser).join(',') + ']';
      return '{' + Object.keys(v).map((k) => JSON.stringify(k) + ':' + ser(v[k])).join(',') + '}';
    }
    const root = docs.length === 1 ? docs[0] : docs;
    measure(root, 0);
    const compact = ser(root);
    const json = beautify(compact, indent === 4 ? '    ' : '  ');
    return { json, docs: docs.length, tags: yamlTags };
  }

  const YAML_SAMPLE_JSON = '{"service":"checkout","version":"2.4.1","replicas":3,"port":8080,"debug":false,' +
    '"database":{"host":"db.internal","port":5432,"pool":{"min":2,"max":20}},"features":["payments","refunds"],' +
    '"limits":{"timeoutSeconds":1.5,"maxBodyBytes":1048576},"banner":"Welcome!\\nMaintenance on Sunday.","owner":null}';
  const YAML_SAMPLE_YAML = [
    '# docker-compose.yml',
    'x-defaults: &defaults',
    '  restart: unless-stopped',
    '  environment:',
    '    TZ: Europe/Lisbon',
    '',
    'services:',
    '  web:',
    '    <<: *defaults',
    '    image: nginx:1.27',
    '    ports:',
    '      - "8080:80"',
    '    depends_on: [api]',
    '  api:',
    '    <<: *defaults',
    '    image: example/api:2.4.1',
    '    command: >',
    '      node server.js',
    '      --port 3000',
    '    healthcheck:',
    '      test: ["CMD", "wget", "-q", "--spider", "http://localhost:3000/health"]',
    '      interval: 30s',
    '      retries: 3',
  ].join('\n') + '\n';

  function initYaml() {
    const input = $('input'), output = $('output'), inGutter = $('inGutter'), outGutter = $('outGutter'), errLine = $('errLine');
    const statusEl = $('status'), statusText = $('statusText'), indentSel = $('indent');
    const copyBtn = $('copyBtn'), downloadBtn = $('downloadBtn'), toYamlBtn = $('toYamlBtn'), toJsonBtn = $('toJsonBtn');
    const issueEl = document.createElement('div');
    issueEl.className = 'issue'; issueEl.hidden = true;
    issueEl.setAttribute('aria-live', 'polite');
    statusEl.after(issueEl);
    let dir = store.get('sj-yaml-dir') === 'json' ? 'json' : 'yaml'; // what the input is converted to
    let lastOutput = '', lastError = null, pendingFix = null;
    const draftKey = () => (dir === 'yaml' ? 'sj-yamljson' : 'sj-yaml');

    const setStatus = (kind, html) => { statusEl.className = 'status' + (kind ? ' ' + kind : ''); statusText.innerHTML = html; };
    const hideIssue = () => { issueEl.hidden = true; issueEl.innerHTML = ''; pendingFix = null; };
    function placeErrLine() {
      if (!lastError) { errLine.hidden = true; return; }
      const top = PAD + (lastError.line - 1) * LH - input.scrollTop;
      errLine.hidden = top < 0 || top > input.clientHeight;
      errLine.style.top = top + 'px';
    }
    function goToError() {
      if (!lastError) return;
      input.focus();
      if (lastError.pos !== undefined) input.setSelectionRange(lastError.pos, Math.min(lastError.pos + 1, input.value.length));
      input.scrollTop = Math.max(0, (lastError.line - 1) * LH - input.clientHeight / 3);
      placeErrLine();
    }
    function clearOutput() {
      lastOutput = ''; output.textContent = ''; setGutter(outGutter, 1);
      copyBtn.disabled = downloadBtn.disabled = true;
    }
    function show(out) {
      lastOutput = out;
      if (dir === 'json' && out.length < 3e6) output.innerHTML = highlight(out); else output.textContent = out;
      setGutter(outGutter, countLines(out));
      output.scrollTop = 0; outGutter.scrollTop = 0;
      copyBtn.disabled = downloadBtn.disabled = false;
    }

    function run() {
      const text = input.value;
      setGutter(inGutter, countLines(text));
      $('inMeta').textContent = text ? fmtBytes(byteLength(text)) : '';
      lastError = null; placeErrLine(); hideIssue();
      drafts.set(draftKey(), text.length < 1e6 ? text : '');
      if (!text.trim()) { clearOutput(); setStatus('', t(dir === 'yaml' ? 'yaml.start' : 'yaml.startYaml')); return; }
      const ind = indentSel.value === '4' ? 4 : 2;
      try {
        if (dir === 'yaml') {
          try { validate(text); } catch (e) {
            clearOutput();
            if (!e || !e.jsonError) { setStatus('bad', t('tooDeep')); return; }
            const lc = lineCol(text, e.pos);
            lastError = { pos: e.pos, line: lc.line };
            placeErrLine();
            setStatus('bad', t('statusErr', { line: N(lc.line), col: N(lc.col), msg: esc(e.msg) }));
            const di = describeIssue(text, e);
            pendingFix = di.fix;
            issueEl.className = 'issue';
            issueEl.innerHTML = issueHtml(text, e, di, { goto: true });
            issueEl.hidden = false;
            return;
          }
          const r = jsonToYaml(text, ind);
          show(r.yaml);
          setStatus('ok', '<strong>' + t('valid') + '</strong> ' + t('yaml.toYamlDone', { lines: r.lines }));
        } else {
          const r = yamlToJson(text, ind);
          show(r.json);
          let msg = '<strong>' + t('yaml.valid') + '</strong> ' + t('yaml.toJsonDone', { lines: countLines(r.json) });
          if (r.docs > 1) msg += ' ' + t('yaml.docs', { n: r.docs });
          if (r.tags) msg += ' ' + t('yaml.tags', { n: r.tags });
          setStatus(r.tags ? 'warn' : 'ok', msg);
        }
      } catch (e) {
        clearOutput();
        if (e && e.yamlError && e.key === 'syntax') {
          lastError = { line: e.vars.line, pos: e.vars.pos }; placeErrLine();
          const msg = e.vars.kind ? t('yaml.e.' + e.vars.kind) : esc(e.vars.reason);
          setStatus('bad', t('statusErr', { line: N(e.vars.line), col: N(e.vars.col), msg }) +
            ' <button type="button" class="goto" data-act="goto">' + t('gotoBtn') + '</button>');
        } else if (e && e.yamlError) setStatus('bad', t('yaml.e.' + e.key));
        else setStatus('bad', t('yaml.e.failed'));
      }
    }
    const schedule = debounce(run, () => (input.value.length > 1e6 ? 400 : 120));

    function setDir(next, carry) {
      // Switching after a conversion carries the result over, so JSON -> YAML -> JSON is two clicks.
      const carried = carry && lastOutput ? lastOutput : null;
      dir = next;
      store.set('sj-yaml-dir', dir);
      toYamlBtn.setAttribute('aria-checked', String(dir === 'yaml'));
      toJsonBtn.setAttribute('aria-checked', String(dir === 'json'));
      $('inLabel').textContent = dir === 'yaml' ? 'JSON' : 'YAML';
      $('outLabel').textContent = dir === 'yaml' ? 'YAML' : 'JSON';
      input.placeholder = dir === 'yaml' ? input.dataset.phJson : input.dataset.phYaml;
      input.value = carried !== null ? carried : drafts.get(draftKey()) || '';
      input.scrollTop = 0;
      run();
    }

    input.addEventListener('input', schedule);
    input.addEventListener('scroll', () => { inGutter.scrollTop = input.scrollTop; placeErrLine(); });
    output.addEventListener('scroll', () => { outGutter.scrollTop = output.scrollTop; });
    enableTabKey(input, () => '  '); // YAML doesn't allow tabs for indentation
    toYamlBtn.addEventListener('click', () => { if (dir !== 'yaml') setDir('yaml', true); });
    toJsonBtn.addEventListener('click', () => { if (dir !== 'json') setDir('json', true); });
    indentSel.addEventListener('change', () => { store.set('sj-yaml-indent', indentSel.value); run(); });
    const onStatusClick = (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      if (btn.dataset.act === 'goto') goToError();
      else if (btn.dataset.act === 'fix' && pendingFix) { replaceText(input, pendingFix.text); toast(t('fixedToast')); run(); }
    };
    issueEl.addEventListener('click', onStatusClick);
    statusEl.addEventListener('click', onStatusClick);
    copyBtn.addEventListener('click', async () => { toast(t((await copyText(lastOutput)) ? 'copied' : 'copyFail')); });
    downloadBtn.addEventListener('click', () => {
      const blob = new Blob([lastOutput], { type: dir === 'yaml' ? 'application/yaml' : 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = dir === 'yaml' ? 'data.yaml' : 'data.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    $('clearBtn').addEventListener('click', () => { input.value = ''; run(); input.focus(); });
    $('sampleBtn').addEventListener('click', () => { input.value = dir === 'yaml' ? beautify(YAML_SAMPLE_JSON, '  ') : YAML_SAMPLE_YAML; run(); });
    $('fileInput').addEventListener('change', (e) => {
      // A .yaml file is converted to JSON and a .json file to YAML, whichever direction was chosen.
      const f = e.target.files[0];
      if (f) {
        const want = /\.ya?ml$/i.test(f.name) ? 'json' : /\.json$/i.test(f.name) ? 'yaml' : dir;
        if (want !== dir) setDir(want, false);
        readFileInto(f, input, run);
      }
      e.target.value = '';
    });
    attachDrop(input, run);

    if (store.get('sj-yaml-indent') === '4') indentSel.value = '4';
    setDir(dir, false);
  }

  /* ---------- opened from disk (file://): make folder links open the page inside ----------
   * Web servers turn "json-minifier/" into "json-minifier/index.html"; browsers reading local files don't. */
  const IS_FILE = location.protocol === 'file:';
  const fileHref = (h) => {
    if (!IS_FILE || /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(h)) return h;
    const k = h.indexOf('#'), path = k < 0 ? h : h.slice(0, k), hash = k < 0 ? '' : h.slice(k);
    if (path === '.' || path === '..') return path + '/index.html' + hash;
    return path.endsWith('/') ? path + 'index.html' + hash : h;
  };
  if (IS_FILE) document.querySelectorAll('a[href]').forEach((a) => a.setAttribute('href', fileHref(a.getAttribute('href'))));

  /* ---------- theme (every page) + start the page's tool ---------- */
  const themeBtn = $('themeBtn');
  if (themeBtn) themeBtn.addEventListener('click', () => {
    const root = document.documentElement;
    const dark = root.dataset.theme === 'dark';
    root.dataset.theme = dark ? 'light' : 'dark';
    store.set('sj-theme', root.dataset.theme);
  });

  document.querySelectorAll('input.remember').forEach((cb) => {
    cb.checked = keepDrafts();
    cb.addEventListener('change', () => {
      drafts.setKeep(cb.checked);
      toast(t(cb.checked ? 'keepOn' : 'keepOff'));
    });
  });

  // Language menu: remember the language the visitor picks. English pages send visitors who picked
  // another language to that language's version of the page (see the build's head script).
  document.querySelectorAll('.lang-menu').forEach((menu) => {
    menu.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-lang]');
      if (a) store.set('sj-lang', a.dataset.lang);
    });
    document.addEventListener('click', (e) => { if (!menu.contains(e.target)) menu.open = false; });
    menu.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });
  });

  // Language suggestion: if the browser is set to one of the site's languages and this page is in another,
  // a small bar (in the browser's language) offers this page in that language. It uses only the browser's
  // own language setting (navigator.languages): no location lookup, nothing is sent anywhere.
  // Not shown once the visitor has picked a language in the menu or in the bar, or closed the bar.
  const current = (document.querySelector('.lang-menu a[aria-current]') || { dataset: {} }).dataset.lang;
  const wanted = pickLanguage(navigator.languages || [navigator.language], Object.keys(S.langBars));
  if (current && wanted && wanted !== current && !store.get('sj-lang') && !store.get('sj-lang-bar') && !framedCrossOrigin) {
    const target = document.querySelector('.lang-menu a[data-lang="' + wanted + '"]');
    const L = S.langBars[wanted];
    if (target) {
      const bar = document.createElement('div');
      bar.className = 'lang-bar';
      bar.lang = target.getAttribute('hreflang');
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', L.text);
      bar.setAttribute('data-nosnippet', ''); // keep it out of Google's search snippets
      const text = document.createElement('span');
      text.textContent = L.text;
      const open = document.createElement('a');
      open.className = 'btn small';
      open.href = target.getAttribute('href');
      open.hreflang = target.getAttribute('hreflang');
      open.textContent = L.open;
      open.addEventListener('click', () => store.set('sj-lang', wanted));
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'lang-bar-close';
      close.setAttribute('aria-label', L.close);
      close.title = L.close;
      close.textContent = '×';
      close.addEventListener('click', () => { store.set('sj-lang-bar', '1'); bar.remove(); });
      bar.append(text, open, close);
      document.body.appendChild(bar);
    }
  }

  // Info tooltips: hover and keyboard focus are handled in CSS; a click or tap toggles it (for touch screens),
  // and a click elsewhere or Esc closes it.
  document.querySelectorAll('.info-tip').forEach((btn) => {
    const box = btn.parentElement;
    const set = (open) => { box.classList.toggle('open', open); btn.setAttribute('aria-expanded', open); };
    btn.addEventListener('click', (e) => { e.stopPropagation(); set(!box.classList.contains('open')); });
    btn.addEventListener('keydown', (e) => { if (e.key === 'Escape') { set(false); btn.blur(); } });
    document.addEventListener('click', (e) => { if (!box.contains(e.target)) set(false); });
  });

  const tool = document.body.dataset.tool;
  if (tool === 'beautify' || tool === 'minify') initFormat(tool);
  else if (tool === 'compare') initCompare();
  else if (tool === 'edit') initEdit();
  else if (tool === 'jwt') initJwt();
  else if (tool === 'csv') initCsv();
  else if (tool === 'yaml') initYaml();


  // Expose the pure functions for testing.
  const edit = (text, cmd) => runEdit(parseTree(text), cmd, true);
  const diff = (a, b) => { const rows = [], changes = []; merge(exactValue(a), exactValue(b), true, true, '$', 0, '', '', '', rows, changes); return changes; };
  window.SecureJSON = { pickLanguage, diff, validate, minify, beautify, sortJSON, exactValue, numKey, toText, parseJSON, repair, classify, fixSummary, edit, decodeJwt, jsonToCsv, csvToJson, jsonToYaml, yamlToJson };
})();
