/*! Secure JSON | Copyright (c) 2026 Secure JSON, https://securejson.com | All rights reserved.
 * Proprietary: copying, hosting or redistributing this code without written permission is not allowed. */
/* All processing happens locally in the browser.
 * Each tool page sets <body data-tool="beautify|minify|compare">; this script wires up that tool. */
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

  /* ---------- small helpers ---------- */
  const $ = (id) => document.getElementById(id);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable or full */ } },
  };
  // The JSON people paste ("drafts") is kept in sessionStorage: this tab only, erased when it closes,
  // so switching between tools keeps it. Only when the visitor ticks "Keep my JSON after closing the tab"
  // is it also saved to localStorage, on their own device. It is never sent anywhere.
  const DRAFT_KEYS = ['sj-input', 'sj-left', 'sj-right'];
  const keepDrafts = () => store.get('sj-remember') === '1';
  // Browsers bring sessionStorage back when a closed tab is reopened or a session is restored, so
  // "erased when the tab closes" needs help: unless keeping is on, a draft is only reused when this page
  // was opened from a link on the site in the last few seconds, or reloaded.
  try {
    const nav = ((performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {}).type;
    const carried = Date.now() - (+sessionStorage.getItem('sj-carry') || 0) < 10000;
    sessionStorage.removeItem('sj-carry');
    if (!keepDrafts() && !carried && nav !== 'reload') DRAFT_KEYS.forEach((k) => sessionStorage.removeItem(k));
  } catch (e) { /* storage unavailable */ }
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (a && a.origin === location.origin) try { sessionStorage.setItem('sj-carry', String(Date.now())); } catch (err) { /* storage unavailable */ }
  }, true);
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
  const esc = (s) => s.replace(/[&<>"]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'));
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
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
  function sortDeep(v) {
    if (Array.isArray(v)) return v.map(sortDeep);
    if (isObj(v)) {
      // A prototype-less object, so a key named "__proto__" is stored as a normal key instead of being dropped.
      const o = Object.create(null);
      Object.keys(v).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).forEach((k) => { o[k] = sortDeep(v[k]); });
      return o;
    }
    return v;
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
  function primHtml(v) {
    const t = JSON.stringify(v);
    if (typeof v === 'string') return '<span class="s">' + esc(t) + '</span>';
    if (typeof v === 'number') return '<span class="n">' + t + '</span>';
    if (typeof v === 'boolean') return '<span class="b">' + t + '</span>';
    return '<span class="z">null</span>';
  }
  const P = (c) => '<span class="p">' + c + '</span>';
  const keyHtml = (k) => '<span class="k">' + esc(JSON.stringify(k)) + '</span>' + P(':') + ' ';

  /* ---------- issue panel (shared by all tools) ---------- */
  // The build sets <body data-guide> to the error guide in the page's own language.
  const guideUrl = (() => {
    const g = document.body.dataset.guide;
    if (!g) return '';
    try { return new URL(location.protocol === 'file:' ? g + 'index.html' : g, location.href).href; } catch (e) { return ''; }
  })();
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
        (guideUrl ? '<a class="more" href="' + esc(guideUrl) + '">' + t('moreErrors') + '</a>' : '') +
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
      copyBtn.disabled = downloadBtn.disabled = true;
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
      drafts.set('sj-input', text.length < 1e6 ? text : '');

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
          const v = sortDeep(parseJSON(text));
          out = mode === 'minify' ? JSON.stringify(v) : JSON.stringify(v, null, unit());
        } else {
          out = mode === 'minify' ? minify(text) : beautify(text, unit());
        }
      } catch (e) {
        clearOutput();
        setStatus('bad', t('sortFail'));
        return;
      }
      lastOutput = out;
      if (out.length < 3e6) output.innerHTML = highlight(out); else output.textContent = out;
      const lines = countLines(out);
      setGutter(outGutter, lines);
      copyBtn.disabled = downloadBtn.disabled = false;

      const inB = byteLength(text), outB = byteLength(out);
      let msg;
      if (mode === 'minify') {
        const pct = inB ? Math.round((1 - outB / inB) * 100) : 0;
        msg = '<strong>' + t('valid') + '</strong> ' + t(pct > 0 ? 'minifiedSmaller' : 'minifiedSame', { from: fmtBytes(inB), to: fmtBytes(outB), pct });
      } else {
        msg = '<strong>' + t('valid') + '</strong> ' + t('beautifiedInfo', { lines, size: fmtBytes(outB) });
      }
      if (fixNote) msg += ' ' + t('autoFixDone', { summary: esc(fixNote.summary) }) + '<button type="button" class="goto" data-act="undo">' + t('undo') + '</button>';
      setStatus('ok', msg);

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

    // Beautify and Minify share the saved input, so switching tools keeps your JSON.
    const savedIndent = store.get('sj-indent');
    if (indentSel && savedIndent) indentSel.value = savedIndent;
    if (sortKeys) sortKeys.checked = store.get('sj-sort') === '1';
    input.value = drafts.get('sj-input') || '';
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
  function short(v) {
    const t = JSON.stringify(v);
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
    if (ta === tb && a === b) {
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
    try { validate(text); return { value: parseJSON(text) }; }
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
    const html = ['<table><colgroup><col style="width:3.4rem"><col><col style="width:3.4rem"><col></colgroup><tbody>'];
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

  function initCompare() {
    const left = $('left'), right = $('right');
    const sides = { left, right };
    const issuesEl = document.createElement('div');
    issuesEl.className = 'issues';
    $('diffSummary').after(issuesEl);
    let fixes = {};

    function runCompare() {
      const lt = left.value, rt = right.value;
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
      ta.addEventListener('input', scheduleCompare);
      enableTabKey(ta, () => IND);
      attachDrop(ta, runCompare);
    });
    $('onlyDiffs').addEventListener('change', runCompare);
    $('swapBtn').addEventListener('click', () => { const t = left.value; left.value = right.value; right.value = t; runCompare(); });
    $('cmpClearBtn').addEventListener('click', () => { left.value = right.value = ''; runCompare(); left.focus(); });
    $('cmpSampleBtn').addEventListener('click', () => {
      left.value = JSON.stringify({ name: 'checkout-service', version: '2.3.0', port: 8080, debug: true,
        database: { host: 'db.internal', pool: 10, ssl: false }, features: ['coupons', 'gift-cards'], owner: 'payments' }, null, 2);
      right.value = JSON.stringify({ version: '2.4.0', name: 'checkout-service', port: 8080,
        database: { host: 'db.internal', pool: 25, ssl: true, timeoutMs: 3000 }, features: ['coupons', 'gift-cards', 'wallets'], owner: 'payments' }, null, 2);
      runCompare();
    });

    left.value = drafts.get('sj-left') || '';
    right.value = drafts.get('sj-right') || '';
    runCompare();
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

  // Expose the pure functions for testing.
  window.SecureJSON = { validate, minify, beautify, sortDeep, parseJSON, repair, classify, fixSummary };
})();
