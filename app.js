/* JSON Workbench — all processing happens locally in the browser.
 * Each tool page sets <body data-tool="beautify|minify|compare">; this script wires up that tool. */
(() => {
  'use strict';

  /* ---------- small helpers ---------- */
  const $ = (id) => document.getElementById(id);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable or full */ } },
  };
  const esc = (s) => s.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
  // validate() accepts a leading byte order mark, JSON.parse() does not, so strip it first.
  const parseJSON = (t) => JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t);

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

  /* ---------- validator with precise, human error messages ---------- */
  function validate(s) {
    let i = 0;
    const n = s.length;
    const fail = (msg, at = i) => { throw { jsonError: true, msg, pos: Math.min(at, n) }; };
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
            if (!/^[0-9a-fA-F]{4}$/.test(s.substr(i + 2, 4))) fail('Invalid \\u escape. It needs exactly 4 hex digits, like \\u00e9');
            i += 6;
          } else fail(e === undefined ? 'Unterminated string: missing closing quote' : 'Invalid escape "\\' + e + '" in string');
          continue;
        }
        if (c < 32) fail(c === 10 || c === 13 ? 'Line break inside a string. Write \\n instead' : 'Control character inside a string. Escape it, for example \\t');
        i++;
      }
      fail('Unterminated string: missing closing quote', start);
    }
    function num() {
      NUM.lastIndex = i;
      const m = NUM.exec(s);
      if (!m) fail('Invalid number');
      i += m[0].length;
      const c = s[i];
      if (c >= '0' && c <= '9') fail('Numbers cannot start with a leading zero', i - m[0].length);
      if (c === '.' || c === 'e' || c === 'E') fail('Invalid number');
    }
    function value() {
      ws();
      if (i >= n) fail('Unexpected end of input: a value is missing');
      const c = s[i];
      if (c === '{') return obj();
      if (c === '[') return arr();
      if (c === '"') return str();
      if (c === '-' || (c >= '0' && c <= '9')) return num();
      if (s.startsWith('true', i)) { i += 4; return; }
      if (s.startsWith('false', i)) { i += 5; return; }
      if (s.startsWith('null', i)) { i += 4; return; }
      if (c === "'") fail('Strings must use double quotes, not single quotes');
      if (c === '/') fail('Comments are not allowed in JSON');
      if (c === '}' || c === ']' || c === ',') fail('Unexpected "' + c + '": a value is missing');
      const w = /^[A-Za-z_$][\w$]*/.exec(s.slice(i, i + 40));
      if (w) {
        if (/^(undefined|NaN|Infinity)$/.test(w[0])) fail(w[0] + ' is not valid JSON. Use null or a string instead');
        if (/^(True|False|TRUE|FALSE|None|NULL|Null)$/.test(w[0])) fail('"' + w[0] + '" is not valid. JSON uses lowercase true, false and null');
        fail('Unexpected word "' + w[0] + '". Text values need double quotes');
      }
      fail('Unexpected character "' + c + '"');
    }
    function obj() {
      i++; ws();
      if (s[i] === '}') { i++; return; }
      for (;;) {
        ws();
        if (s[i] !== '"') {
          if (i >= n) fail('Unexpected end of input: missing "}"');
          if (s[i] === '}') fail('Trailing comma before "}". Remove the last comma');
          if (s[i] === "'") fail('Property names must use double quotes, not single quotes');
          if (s[i] === '/') fail('Comments are not allowed in JSON');
          fail('Property names must be in double quotes, like "name"');
        }
        str(); ws();
        if (s[i] !== ':') fail(i >= n ? 'Unexpected end of input: expected ":"' : 'Expected ":" after the property name');
        i++;
        value(); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === '}') { i++; return; }
        if (s[i] === '/') fail('Comments are not allowed in JSON');
        if (i >= n) fail('Unexpected end of input: missing "}"');
        fail('Expected "," or "}" after the property value');
      }
    }
    function arr() {
      i++; ws();
      if (s[i] === ']') { i++; return; }
      for (;;) {
        ws();
        if (s[i] === ']') fail('Trailing comma before "]". Remove the last comma');
        value(); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ']') { i++; return; }
        if (s[i] === '/') fail('Comments are not allowed in JSON');
        if (i >= n) fail('Unexpected end of input: missing "]"');
        fail('Expected "," or "]" after the array item');
      }
    }

    if (s.charCodeAt(0) === 0xfeff) i = 1; // BOM
    value(); ws();
    if (i < n) fail('Unexpected content after the end of the JSON');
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
    r.onerror = () => toast('Could not read that file');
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

  function initFormat(mode) {
    const input = $('input'), output = $('output');
    const inGutter = $('inGutter'), outGutter = $('outGutter'), errLine = $('errLine');
    const statusEl = $('status'), statusText = $('statusText');
    const indentSel = $('indent'), sortKeys = $('sortKeys');
    const copyBtn = $('copyBtn'), downloadBtn = $('downloadBtn');
    const unit = () => (!indentSel ? '  ' : indentSel.value === 'tab' ? '\t' : ' '.repeat(+indentSel.value));
    let lastOutput = '';
    let lastError = null;

    function setStatus(kind, html) {
      statusEl.className = 'status' + (kind ? ' ' + kind : '');
      statusText.innerHTML = html;
    }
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

    function runFormat() {
      const text = input.value;
      setGutter(inGutter, countLines(text));
      $('inMeta').textContent = text ? fmtBytes(byteLength(text)) : '';
      lastError = null; placeErrLine();
      store.set('jw-input', text.length < 1e6 ? text : '');

      if (!text.trim()) {
        clearOutput();
        setStatus('', 'Paste JSON on the left to get started.');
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
          setStatus('bad', '<strong>Line ' + lc.line + ', column ' + lc.col + ':</strong> ' + esc(e.msg) + '.<button type="button" class="goto" id="gotoErr">Show me</button>');
          $('gotoErr').addEventListener('click', goToError);
        } else {
          setStatus('bad', 'This JSON is nested too deeply to check.');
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
        setStatus('bad', 'This JSON is too large or too deeply nested to sort. Turn off sorting and try again.');
        return;
      }
      lastOutput = out;
      if (out.length < 3e6) output.innerHTML = highlight(out); else output.textContent = out;
      const lines = countLines(out);
      setGutter(outGutter, lines);
      copyBtn.disabled = downloadBtn.disabled = false;

      const inB = byteLength(text), outB = byteLength(out);
      if (mode === 'minify') {
        const pct = inB ? Math.round((1 - outB / inB) * 100) : 0;
        setStatus('ok', '<strong>Valid JSON.</strong> Minified from ' + fmtBytes(inB) + ' to ' + fmtBytes(outB) + (pct > 0 ? ' (' + pct + '% smaller).' : '. It was already minified.'));
      } else {
        setStatus('ok', '<strong>Valid JSON.</strong> ' + lines.toLocaleString() + ' lines, ' + fmtBytes(outB) + '.');
      }
    }
    const scheduleFormat = debounce(runFormat, () => (input.value.length > 1e6 ? 400 : 120));

    input.addEventListener('input', scheduleFormat);
    input.addEventListener('scroll', () => { inGutter.scrollTop = input.scrollTop; placeErrLine(); });
    output.addEventListener('scroll', () => { outGutter.scrollTop = output.scrollTop; });
    enableTabKey(input, unit);
    if (indentSel) indentSel.addEventListener('change', () => { store.set('jw-indent', indentSel.value); runFormat(); });
    if (sortKeys) sortKeys.addEventListener('change', () => { store.set('jw-sort', sortKeys.checked ? '1' : ''); runFormat(); });

    copyBtn.addEventListener('click', async () => { toast((await copyText(lastOutput)) ? 'Copied' : 'Copy failed. Select the text and copy it manually'); });
    downloadBtn.addEventListener('click', () => {
      const blob = new Blob([lastOutput], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = mode === 'minify' ? 'minified.json' : 'formatted.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    $('clearBtn').addEventListener('click', () => { input.value = ''; runFormat(); input.focus(); });
    $('sampleBtn').addEventListener('click', () => { input.value = SAMPLE; runFormat(); });
    $('fileInput').addEventListener('change', (e) => { readFileInto(e.target.files[0], input, runFormat); e.target.value = ''; });
    attachDrop(input, runFormat);

    // Beautify and Minify share the saved input, so switching tools keeps your JSON.
    const savedIndent = store.get('jw-indent');
    if (indentSel && savedIndent) indentSel.value = savedIndent;
    if (sortKeys) sortKeys.checked = store.get('jw-sort') === '1';
    input.value = store.get('jw-input') || '';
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
      if (e && e.jsonError) { const lc = lineCol(text, e.pos); return { error: label + ' has an error on line ' + lc.line + ', column ' + lc.col + ': ' + e.msg + '.' }; }
      return { error: label + ' could not be read.' };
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
      if (skipped) { html.push('<tr class="gap"><td colspan="4">' + skipped.toLocaleString() + ' unchanged line' + (skipped > 1 ? 's' : '') + '</td></tr>'); skipped = 0; }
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

    function runCompare() {
      const lt = left.value, rt = right.value;
      store.set('jw-left', lt.length < 5e5 ? lt : '');
      store.set('jw-right', rt.length < 5e5 ? rt : '');
      $('leftMeta').textContent = lt ? fmtBytes(byteLength(lt)) : '';
      $('rightMeta').textContent = rt ? fmtBytes(byteLength(rt)) : '';
      const sum = $('diffSummary'), diffEl = $('diff'), list = $('changeList');
      const A = parseSide(lt, 'Original'), B = parseSide(rt, 'Changed');
      diffEl.innerHTML = ''; list.innerHTML = '';
      if (A.error || B.error) {
        sum.innerHTML = [A.error, B.error].filter(Boolean).map((m) => '<span class="chip err">' + esc(m) + '</span>').join('');
        return;
      }
      if (A.empty || B.empty) {
        sum.innerHTML = (A.empty && B.empty) ? '' : '<span class="chip same">Paste JSON in both boxes to see the differences.</span>';
        return;
      }
      const rows = [], changes = [];
      try {
        merge(A.value, B.value, true, true, '$', 0, '', '', '', rows, changes);
      } catch (e) {
        sum.innerHTML = '<span class="chip err">These documents are too large or too deeply nested to compare.</span>';
        return;
      }

      const counts = { add: 0, del: 0, chg: 0 };
      changes.forEach((c) => counts[c.kind]++);
      if (!changes.length) {
        sum.innerHTML = '<span class="chip same">No differences. Both documents contain the same data.</span>';
      } else {
        sum.innerHTML =
          '<span class="chip add">' + counts.add + ' added</span>' +
          '<span class="chip del">' + counts.del + ' removed</span>' +
          '<span class="chip chg">' + counts.chg + ' changed</span>';
      }
      renderDiff(rows, $('onlyDiffs').checked && changes.length > 0);

      list.innerHTML = changes.slice(0, 2000).map((c) => {
        const label = c.kind === 'add' ? 'Added' : c.kind === 'del' ? 'Removed' : 'Changed';
        const detail = c.kind === 'chg' ? short(c.a) + ' → ' + short(c.b) : short(c.kind === 'add' ? c.b : c.a);
        return '<li><span class="tag ' + c.kind + '">' + label + '</span><span><button type="button" data-row="' + c.row + '">' + esc(c.path) + '</button> <span class="meta">' + esc(detail) + '</span></span></li>';
      }).join('') + (changes.length > 2000 ? '<li>…and ' + (changes.length - 2000).toLocaleString() + ' more</li>' : '');
    }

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

    left.value = store.get('jw-left') || '';
    right.value = store.get('jw-right') || '';
    runCompare();
  }

  /* ---------- theme (every page) + start the page's tool ---------- */
  const themeBtn = $('themeBtn');
  if (themeBtn) themeBtn.addEventListener('click', () => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    store.set('jw-theme', root.dataset.theme);
  });

  const tool = document.body.dataset.tool;
  if (tool === 'beautify' || tool === 'minify') initFormat(tool);
  else if (tool === 'compare') initCompare();

  // Expose the pure functions for testing.
  window.JSONWorkbench = { validate, minify, beautify, sortDeep, parseJSON };
})();
