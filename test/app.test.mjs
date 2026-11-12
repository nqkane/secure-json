// Unit tests for the pure functions in src/app.js. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load-app.mjs';

const A = await loadApp();
const BIG = '9007199254740993'; // 2^53 + 1: JSON.parse rounds it to ...992

// validate() throws { jsonError, msg, pos, code }; returns nothing for valid JSON.
const errorOf = (text) => { try { A.validate(text); return null; } catch (e) { return e; } };

test('validate accepts valid JSON, including a byte order mark', () => {
  for (const ok of ['{}', '[]', '0', '-1.5e+10', '"x"', 'true', 'null', ' {"a": [1, {"b": null}]} ', '﻿{"a":1}', '"\\u00e9\\n"']) {
    assert.equal(errorOf(ok), null, ok);
  }
});

test('validate reports the position and kind of common mistakes', () => {
  const cases = [
    ['{"a":1,}', 'trailing comma'],
    ["{'a':1}", 'single quotes'],
    ['{a:1}', 'unquoted key'],
    ['{"a":tru}', 'unquoted value'],
    ['{"a":1 "b":2}', 'missing comma'],
    ['{"a":NaN}', 'NaN'],
    ['{"a":True}', 'Python literal'],
    ['{"a":“x”}', 'smart quotes'],
    ['{"a":1} # note', 'comment'],
    ['{"a":"\\q"}', 'bad escape'],
    ['{"a":1', 'unclosed object'],
    ['', 'empty'],
  ];
  for (const [text, what] of cases) {
    const e = errorOf(text);
    assert.ok(e && e.jsonError, `${what}: should be an error`);
    assert.ok(e.pos >= 0 && e.pos <= text.length, `${what}: position in range`);
    assert.equal(typeof e.msg, 'string', `${what}: has a message`);
  }
  assert.equal(errorOf('{"a":tru}').pos, 5);
  assert.equal(errorOf('{"a":“x”}').code, 'smartQuote');
  assert.equal(errorOf('{"a":1} # note').code, 'comment');
});

test('minify removes whitespace outside strings only', () => {
  assert.equal(A.minify('{ "a b" : [ 1 ,\n\t2 ] }'), '{"a b":[1,2]}');
  assert.equal(A.minify('{"s": "  \\"  x  "}'), '{"s":"  \\"  x  "}');
  assert.equal(A.minify('﻿ [ ]'), '[]');
});

test('minify and beautify keep numbers exactly as written', () => {
  const text = `{"id": ${BIG}, "price": 1.10, "e": 1E+2, "neg": -0.0}`;
  assert.equal(A.minify(text), `{"id":${BIG},"price":1.10,"e":1E+2,"neg":-0.0}`);
  assert.equal(A.beautify(text, '  '), `{\n  "id": ${BIG},\n  "price": 1.10,\n  "e": 1E+2,\n  "neg": -0.0\n}`);
});

test('beautify indents with the chosen unit and keeps empty containers short', () => {
  assert.equal(A.beautify('{"a":[],"b":{},"c":[1,{"d":2}]}', '\t'), '{\n\t"a": [],\n\t"b": {},\n\t"c": [\n\t\t1,\n\t\t{\n\t\t\t"d": 2\n\t\t}\n\t]\n}');
  assert.equal(A.beautify('[]', '  '), '[]');
  const text = '{"x": "a,b:{c}[d]", "y": 1}';
  assert.deepEqual(JSON.parse(A.beautify(text, '    ')), JSON.parse(text), 'punctuation inside strings is left alone');
});

test('sortJSON sorts keys at every level without changing values', () => {
  assert.equal(A.sortJSON('{"b":1,"a":{"d":[{"z":1,"y":2}],"c":2}}'), '{"a":{"c":2,"d":[{"y":2,"z":1}]},"b":1}');
  assert.equal(A.sortJSON('[3,1,2]'), '[3,1,2]', 'lists keep their order');
  assert.equal(A.sortJSON(' "x" '), '"x"');
});

test('sortJSON keeps numbers, escapes and duplicate keys exactly', () => {
  assert.equal(A.sortJSON(`{"b":${BIG},"a":1.10,"c":1e2}`), `{"a":1.10,"b":${BIG},"c":1e2}`);
  assert.equal(A.sortJSON('{"b":"\\u00e9","a":"\\n"}'), '{"a":"\\n","b":"\\u00e9"}');
  assert.equal(A.sortJSON('{"b":1,"a":1,"b":2}'), '{"a":1,"b":1,"b":2}', 'duplicates kept, in order');
  assert.equal(A.sortJSON('{"__proto__":1,"a":2}'), '{"__proto__":1,"a":2}');
  assert.equal(A.sortJSON('{"\\u0062":1,"a":2}'), '{"a":2,"\\u0062":1}', 'sorted by the decoded key');
});

test('numKey treats equal numbers alike and different numbers apart', () => {
  const same = [['1', '1.0'], ['1', '1e0'], ['100', '1E2'], ['1', '10e-1'], ['0', '-0'], ['0.5', '5e-1'], ['0', '0.000']];
  for (const [x, y] of same) assert.equal(A.numKey(x), A.numKey(y), `${x} == ${y}`);
  const diff = [[BIG, '9007199254740992'], ['1', '-1'], ['1.1', '1.01'], ['10', '1'], ['0.1', '0.10000000000000001']];
  for (const [x, y] of diff) assert.notEqual(A.numKey(x), A.numKey(y), `${x} != ${y}`);
});

// JSON round trip: values made inside the app's sandbox have its own Array prototype.
const changes = (a, b) => JSON.parse(JSON.stringify(A.diff(a, b).map((c) => [c.kind, c.path])));

test('diff finds added, removed and changed values with their paths', () => {
  assert.deepEqual(changes('{"a":1,"b":2}', '{"a":1,"b":3,"c":4}'), [['chg', '$.b'], ['add', '$.c']]);
  assert.deepEqual(changes('{"x":[1,2,3]}', '{"x":[1,2]}'), [['del', '$.x[2]']]);
  assert.deepEqual(changes('{"a b":1}', '{"a b":"1"}'), [['chg', '$["a b"]']]);
  assert.deepEqual(changes('{"a":1,"b":2}', '{"b":2,"a":1}'), [], 'key order does not matter');
  assert.deepEqual(changes('[]', '{}'), [['chg', '$']]);
});

test('diff compares numbers exactly', () => {
  assert.deepEqual(changes(`{"id":${BIG}}`, '{"id":9007199254740992}'), [['chg', '$.id']], 'large ids that JSON.parse would round');
  assert.deepEqual(changes('{"p":0.1}', '{"p":0.10000000000000001}'), [['chg', '$.p']]);
  assert.deepEqual(changes('{"n":1,"m":100}', '{"n":1.0,"m":1e2}'), [], 'same number written differently');
  const [c] = A.diff(`[${BIG}]`, '[1]');
  assert.equal(A.toText(c.a), BIG, 'shown exactly');
});

test('diff treats "__proto__" as an ordinary key', () => {
  assert.deepEqual(changes('{"__proto__":{"x":1}}', '{"__proto__":{"x":2}}'), [['chg', '$.__proto__.x']]);
});

test('repair fixes common mistakes into valid JSON', () => {
  const cases = [
    ['{a:1,}', '{"a":1}', ['unquotedKey', 'trailingComma']],
    ["{'a':'b'}", '{"a":"b"}'],
    ['{"a":1 // note\n}', null],
    ['{"a": “x”}', null],
    ['[1,2,]', '[1,2]'],
    ['{"a":True,"b":None}', null],
  ];
  for (const [text, expect, kinds] of cases) {
    const r = A.repair(text);
    assert.ok(r && typeof r.text === 'string', `repairs ${JSON.stringify(text)}`);
    assert.equal(errorOf(r.text), null, `result is valid: ${r.text}`);
    if (expect) assert.equal(A.minify(r.text), expect);
    for (const k of kinds || []) assert.ok(r.fixes[k], `notes ${k}`);
  }
});

test('edit commands change only what they name and keep the rest of the text', () => {
  const doc = `{\n  "items": [\n    {"sku": "A", "qty": 1, "id": ${BIG}},\n    {"sku": "B", "qty": 0}\n  ]\n}`;
  const set = A.edit(doc, 'items[?sku == "A"].qty = 3');
  assert.equal(set.n, 1);
  assert.equal(set.text, doc.replace('"qty": 1', '"qty": 3'), 'formatting and the large id untouched');

  const del = A.edit(doc, 'delete items[?qty == 0]');
  assert.deepEqual(JSON.parse(del.text).items.map((x) => x.sku), ['A']);
  assert.ok(del.text.includes(BIG));

  const ren = A.edit(doc, 'rename items[*].qty to quantity');
  assert.equal(ren.n, 2);
  assert.ok(!ren.text.includes('"qty"') && ren.text.includes('"quantity": 1'));

  const find = A.edit(doc, '..sku');
  assert.equal(find.n, 2);
  assert.equal(find.text, undefined, 'finding changes nothing');
});

test('edit compares large integers exactly in conditions', () => {
  const doc = `[{"id": ${BIG}}, {"id": 9007199254740992}]`;
  assert.equal(A.edit(doc, `[?id == ${BIG}]`).n, 1);
  assert.equal(A.edit(doc, '[?id == 9007199254740992]').n, 1);
});

test('pickLanguage picks the first browser language the site has', () => {
  const codes = ['en', 'zh', 'ru', 'es', 'ja', 'ko', 'vi', 'de', 'fr', 'it', 'pt', 'pl'];
  assert.equal(A.pickLanguage(['de-CH', 'en'], codes), 'de');
  assert.equal(A.pickLanguage(['ar', 'fr-CA', 'en'], codes), 'fr', 'skips languages the site lacks');
  assert.equal(A.pickLanguage(['pt-BR'], codes), 'pt');
  assert.equal(A.pickLanguage(['zh-TW'], codes), 'zh');
  assert.equal(A.pickLanguage(['EN-us'], codes), 'en');
  assert.equal(A.pickLanguage(['ar', 'he'], codes), null);
  assert.equal(A.pickLanguage([], codes), null);
  assert.equal(A.pickLanguage([undefined], codes), null);
});

// JWT decoder. Tokens built here: base64url of JSON, plus a fake signature.
const b64u = (s) => Buffer.from(s, 'utf8').toString('base64url');
const jwt = (h, p, sig = 'c2lnbmF0dXJl') => b64u(typeof h === 'string' ? h : JSON.stringify(h)) + '.' + b64u(typeof p === 'string' ? p : JSON.stringify(p)) + '.' + sig;
const plain = (v) => JSON.parse(JSON.stringify(v));

test('decodeJwt reads the header and payload, and keeps big numbers exact', () => {
  const tok = jwt({ alg: 'HS256', typ: 'JWT' }, `{"sub":"ä-1","id":${BIG},"exp":1700000000}`);
  for (const input of [tok, '  Bearer ' + tok + '\n', `"${tok}"`, tok.slice(0, 20) + '\n' + tok.slice(20)]) {
    const r = A.decodeJwt(input);
    assert.equal(r.error, undefined, input);
    assert.equal(r.alg, 'HS256');
    assert.equal(r.signature, 'c2lnbmF0dXJl');
    assert.deepEqual(plain(r.header.value), { alg: 'HS256', typ: 'JWT' });
    assert.equal(r.payload.json, true);
    assert.equal(r.payload.text, `{\n  "sub": "ä-1",\n  "id": ${BIG},\n  "exp": 1700000000\n}`);
  }
});

test('decodeJwt explains tokens it cannot read', () => {
  const code = (s) => { const r = A.decodeJwt(s); return r.error && [r.error.key, r.error.part || '']; };
  assert.deepEqual(plain(A.decodeJwt('  ')), { empty: true });
  assert.deepEqual(code('abc.def'), ['parts', '']);
  assert.deepEqual(code('a.b.c.d.e'), ['jwe', '']);
  assert.deepEqual(code('a+b.e30.x'), ['b64', 'header']);
  assert.deepEqual(code(b64u('{"alg":') + '.e30.x'), ['json', 'header']);
  assert.deepEqual(code(b64u('[1]') + '.e30.x'), ['notObject', 'header']);
  assert.deepEqual(code(Buffer.from([0xff, 0xfe]).toString('base64url') + '.e30.x'), ['utf8', 'header']);
  assert.deepEqual(code(jwt({ alg: 'HS256' }, {}, 'bad sig!')), ['b64', 'signature']);
});

test('decodeJwt shows a non-JSON payload as text, and accepts unsigned tokens', () => {
  const r = A.decodeJwt(jwt({ alg: 'none' }, 'hello', ''));
  assert.equal(r.error, undefined);
  assert.equal(r.payload.json, false);
  assert.equal(r.payload.text, 'hello');
  assert.equal(r.signature, '');
  assert.equal(r.alg, 'none');
});

const csvErrorOf = (f) => { try { f(); return null; } catch (e) { return e.csvError ? e.key : e; } };

test('jsonToCsv flattens nested objects, quotes cells and keeps numbers exact', () => {
  const r = A.jsonToCsv(`[{"id":${BIG},"name":"Chen, Wei","customer":{"city":"Lisbon"},"tags":["a","b"],"note":"say \\"hi\\""},{"id":2,"extra":null}]`, ',');
  assert.equal(r.csv, [
    'id,name,customer.city,tags,note,extra',
    `${BIG},"Chen, Wei",Lisbon,"[""a"",""b""]","say ""hi""",`,
    '2,,,,,',
  ].join('\n'));
  assert.deepEqual([r.rows, r.cols, r.from], [2, 6, null]);
});

test('jsonToCsv converts the list inside an API response, a single object, and a list of lists', () => {
  const r = A.jsonToCsv('{"total":2,"data":[{"a":1},{"a":2}]}', ';');
  assert.deepEqual([r.csv, r.from], ['a\n1\n2', 'data']);
  assert.equal(A.jsonToCsv('{"a":1,"b":"x;y"}', ';').csv, 'a;b\n1;"x;y"');
  assert.equal(A.jsonToCsv('[["a","b"],[1,true]]', '\t').csv, 'a\tb\n1\ttrue');
  assert.equal(csvErrorOf(() => A.jsonToCsv('42', ',')), 'notTable');
  assert.equal(csvErrorOf(() => A.jsonToCsv('[]', ',')), 'emptyList');
});

test('csvToJson reads quotes, line breaks, delimiters and nested columns', () => {
  const r = A.csvToJson('﻿id;name;address.city;zip\r\n1;"Chen; ""Wei""";Lisbon;007\r\n2;"two\nlines";;\r\n', { delim: 'auto', types: true });
  assert.equal(r.delim, ';');
  assert.deepEqual([r.rows, r.cols], [2, 4]);
  assert.deepEqual(JSON.parse(r.json), [
    { id: 1, name: 'Chen; "Wei"', address: { city: 'Lisbon' }, zip: '007' },
    { id: 2, name: 'two\nlines', address: { city: '' }, zip: '' },
  ]);
});

test('csvToJson keeps big numbers exact, and keeps text when type detection is off', () => {
  assert.equal(A.minify(A.csvToJson(`id\n${BIG}`, { types: true }).json), `[{"id":${BIG}}]`);
  assert.equal(A.minify(A.csvToJson('ok,list\ntrue,"[1,2]"', { types: true }).json), '[{"ok":true,"list":[1,2]}]');
  assert.deepEqual(JSON.parse(A.csvToJson('ok,n\ntrue,5', { types: false }).json), [{ ok: 'true', n: '5' }]);
  assert.equal(csvErrorOf(() => A.csvToJson('a,b\n1,"open', {})), 'unclosed');
});

test('JSON -> CSV -> JSON gives back the same data', () => {
  const json = '[{"id":1,"user":{"name":"Ana","admin":true},"tags":["x"],"score":12.50}]';
  const back = A.csvToJson(A.jsonToCsv(json, ',').csv, { types: true }).json;
  assert.equal(A.minify(back), '[{"id":1,"user":{"name":"Ana","admin":true},"tags":["x"],"score":12.50}]');
});

const yamlErrorOf = (fn) => { try { fn(); } catch (e) { return e.key === 'syntax' ? e.vars.kind || 'syntax' : e.key; } return null; };

test('jsonToYaml keeps key order and exact numbers, and quotes text YAML would read as something else', () => {
  const y = A.jsonToYaml(`{"name":"web","id":${BIG},"ratio":1.50,"on":"yes","date":"2026-03-14","ver":"1.0","empty":"","n":null,"list":[],"obj":{}}`).yaml;
  assert.equal(y, `name: web\nid: ${BIG}\nratio: 1.50\n"on": "yes"\ndate: "2026-03-14"\nver: "1.0"\nempty: ""\n"n": null\nlist: []\nobj: {}\n`);
});

test('jsonToYaml writes nested lists and objects, text blocks, and the chosen indent', () => {
  assert.equal(A.jsonToYaml('{"a":[{"b":1,"c":[2,3]},[4]]}').yaml, 'a:\n  - b: 1\n    c:\n      - 2\n      - 3\n  - - 4\n');
  assert.equal(A.jsonToYaml('{"t":"one\\ntwo\\n"}').yaml, 't: |\n  one\n  two\n');
  assert.equal(A.jsonToYaml('{"a":{"b":1}}', 4).yaml, 'a:\n    b: 1\n');
});

test('yamlToJson keeps numbers exact, reads YAML 1.2, applies merges and drops custom tags', () => {
  const r = A.yamlToJson(`base: &b\n  retries: 3\nsvc:\n  <<: *b\n  id: ${BIG}\n  t: 1.50\n  hex: 0x1F\n  yes: no\n  when: 2026-03-14\n  ref: !Ref Bucket\n`);
  assert.equal(A.minify(r.json), `{"base":{"retries":3},"svc":{"retries":3,"id":${BIG},"t":1.50,"hex":31,"yes":"no","when":"2026-03-14","ref":"Bucket"}}`);
  assert.equal(r.tags, 1);
  const docs = A.yamlToJson('a: 1\n---\nb: 2\n');
  assert.equal(docs.docs, 2);
  assert.equal(A.minify(docs.json), '[{"a":1},{"b":2}]');
});

test('yamlToJson explains common YAML mistakes, with the line', () => {
  assert.equal(yamlErrorOf(() => A.yamlToJson('a: 1\na: 2')), 'dupKey');
  assert.equal(yamlErrorOf(() => A.yamlToJson('a:\n  b: 1\n c: 2')), 'indent');
  assert.equal(yamlErrorOf(() => A.yamlToJson('a:\n\tb: 1')), 'tabs');
  assert.equal(yamlErrorOf(() => A.yamlToJson('a: "open')), 'unclosed');
  assert.equal(yamlErrorOf(() => A.yamlToJson('# only a comment')), 'empty');
  try { A.yamlToJson('ok: 1\nok: 2'); } catch (e) { assert.equal(e.vars.line, 2); }
});

test('yamlToJson stops aliases that would blow up the output', () => {
  let y = 'a: &a [x, x, x, x, x, x, x, x, x, x]\n';
  for (const [p, q] of [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e'], ['e', 'f'], ['f', 'g'], ['g', 'h']]) y += `${q}: &${q} [${Array(10).fill('*' + p).join(', ')}]\n`;
  assert.equal(yamlErrorOf(() => A.yamlToJson(y)), 'tooLarge');
  // Rejected before any text is built, so the page doesn't freeze while typing.
  let big = 'a: &a [xxxxxxxx, xxxxxxxx, xxxxxxxx, xxxxxxxx, xxxxxxxx, xxxxxxxx, xxxxxxxx, xxxxxxxx, xxxxxxxx]\n';
  for (let i = 1; i < 20; i++) big += `n${i}: &n${i} [${Array(9).fill(i === 1 ? '*a' : `*n${i - 1}`).join(', ')}]\n`;
  const start = performance.now();
  assert.equal(yamlErrorOf(() => A.yamlToJson(big)), 'tooLarge');
  assert.ok(performance.now() - start < 200, 'an alias bomb is rejected quickly');
});

test('yamlToJson writes repeated aliases in full, and stops cycles and very deep nesting', () => {
  assert.equal(JSON.parse(A.yamlToJson('a: &x {k: [1, 2]}\nb: *x\nc: [*x, *x]').json).c[1].k[1], 2);
  assert.equal(yamlErrorOf(() => A.yamlToJson('a: &x\n  self: *x')), 'cycle');
  assert.equal(yamlErrorOf(() => A.yamlToJson('[' .repeat(2100) + ']'.repeat(2100))), 'failed');
  // A shared part that is fine on its own, but goes too deep where it is reused deeper down.
  const deep = '[' .repeat(1500) + ']'.repeat(1500);
  assert.equal(yamlErrorOf(() => A.yamlToJson(`a: &d ${deep}\nb: ${'['.repeat(600)}*d${']'.repeat(600)}`)), 'failed');
});

test('JSON -> YAML -> JSON gives back the same data, also for tricky text', () => {
  const odd = ['', ' ', 'a ', ' a', 'yes', 'No', 'ON', 'true', 'null', '~', '-', '- a', '?', ':', 'a:', 'a: b', 'a:b', '#', 'a #b', '@a', '!a', '&a', '*a', '|', '>', '%a', '[a]', '{a}', '"', "'", '0', '1.0', '1e3', '.5', '0x10', '.inf', '2026-03-14', '12:30', 'y', '<<', 'a\nb', 'a\n', 'a\n\n', '\n', ' a\nb', 'a \nb', 'a\r\nb', 'a\tb', 'é', '日本', 'a\n---\nb', '\\'];
  const value = { list: odd, obj: Object.fromEntries(odd.map((s, k) => [s || 'empty', k])), big: 1, nested: [{ a: [[]] }, {}] };
  const json = JSON.stringify(value).replace('"big":1', `"big":${BIG}`);
  assert.equal(A.minify(A.yamlToJson(A.jsonToYaml(json).yaml).json), json);
});
