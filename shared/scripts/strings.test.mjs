import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { coverage, flatten, generate, placeholders, validateLocale } from './strings.mjs';

test('flatten joins nested keys with dots and numbers array items', () => {
  assert.deepEqual(flatten({ a: { b: 'x' }, l: ['p', 'q'] }), { 'a.b': 'x', 'l.0': 'p', 'l.1': 'q' });
});

test('placeholders lists every argument, plural ones included, sorted', () => {
  assert.deepEqual(placeholders('{n, plural, one {# day} other {# days}} for {name}'), ['n', 'name']);
});

test('placeholders finds arguments nested inside select branches', () => {
  assert.deepEqual(placeholders('{unit, select, ayahs {{n, plural, one {ayah} other {ayat}}} other {{n}}}'), ['n', 'unit']);
});

const en = { greet: 'Hello {name}', khatmah: 'Your Khatmah', plain: 'Read' };
const terms = { Khatmah: { en: 'Khatmah', ha: 'Khatma' } };

test('validateLocale accepts a valid partial locale', () => {
  assert.deepEqual(validateLocale(en, { greet: 'Sannu {name}' }, 'ha', terms), []);
});

test('validateLocale rejects a key that English does not have', () => {
  const errors = validateLocale(en, { x: 'y' }, 'ha', terms);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /unknown key "x"/);
});

test('validateLocale rejects broken ICU syntax and names the key', () => {
  const errors = validateLocale(en, { greet: '{name, plural, one {' }, 'ha', terms);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /greet/);
});

test('validateLocale rejects a renamed placeholder', () => {
  const errors = validateLocale(en, { greet: 'Bonjour {nom}' }, 'fr', terms);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /greet/);
  assert.match(errors[0], /placeholder/);
});

test('validateLocale rejects a protected term that was translated freely', () => {
  const errors = validateLocale(en, { khatmah: 'Karatun ku' }, 'ha', terms);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Khatma/);
});

test('validateLocale skips protected terms a language has no rendering for', () => {
  assert.deepEqual(validateLocale(en, { khatmah: 'Votre lecture' }, 'fr', terms), []);
});

test('coverage is the share of English keys translated', () => {
  assert.equal(coverage({ a: '1', b: '2' }, { a: 'x' }), 0.5);
});

function fixture(locales) {
  const root = mkdtempSync(join(tmpdir(), 'strings-'));
  const dir = join(root, 'shared/strings');
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'languages.json'),
    JSON.stringify([
      { code: 'en', name: 'English', nativeName: 'English', rtl: false, reviewed: true },
      { code: 'ar', name: 'Arabic', nativeName: 'العربية', rtl: true, reviewed: false },
      { code: 'zh-Hans', name: 'Chinese (Simplified)', nativeName: '简体中文', rtl: false, reviewed: false },
    ]),
  );
  writeFileSync(join(dir, 'protected-terms.json'), '{}');
  for (const [code, tree] of Object.entries(locales)) writeFileSync(join(dir, `${code}.json`), JSON.stringify(tree));
  return root;
}

test('generate writes the TS catalog, per-language modules and ARB files', () => {
  const root = fixture({ en: { a: { b: 'x' }, l: ['p', 'q'] }, ar: { a: { b: 'س' } } });
  const files = generate(root);
  const catalog = files['mobile/src/i18n/generated/catalog.ts'];
  assert.match(catalog, /export type MessageKey = 'a\.b' \| 'l\.0' \| 'l\.1';/);
  assert.match(catalog, /export type LanguageCode = 'en' \| 'ar' \| 'zh-Hans';/);
  assert.match(catalog, /code: 'ar'[^}]*rtl: true/);
  assert.match(catalog, /code: 'ar'[^}]*coverage: 0\.3333/);
  assert.match(catalog, /code: 'zh-Hans'[^}]*coverage: 0[,\s]/);
  assert.match(catalog, /'zh-Hans': \(\) => require\('\.\/messages\/zh-Hans'\)\.default/);
  assert.match(files['mobile/src/i18n/generated/messages/ar.ts'], /"a\.b": "س"/);
  assert.ok('mobile/src/i18n/generated/messages/zh-Hans.ts' in files);
  const arb = JSON.parse(files['app/lib/l10n/generated/app_ar.arb']);
  assert.equal(arb['@@locale'], 'ar');
  assert.equal(arb.a_b, 'س');
  assert.equal(JSON.parse(files['app/lib/l10n/generated/app_zh_Hans.arb'])['@@locale'], 'zh_Hans');
  assert.equal(JSON.parse(files['app/lib/l10n/generated/app_en.arb']).l_1, 'q');
});

test('generate refuses invalid locales and names the file', () => {
  const root = fixture({ en: { greet: 'Hi {name}' }, ar: { greet: 'مرحبا {nom}' } });
  assert.throws(() => generate(root), /ar\.json/);
});

test('validateLocale ignores a protected term that is only a placeholder name or part of a word', () => {
  const en = { a: '{surah} {from}', b: 'Audio from everyayah.com' };
  const loc = { a: '{surah} {from}', b: 'الصوت من everyayah.com' };
  const terms = { surah: { ar: 'سور' }, ayah: { ar: 'آي' } };
  assert.deepEqual(validateLocale(en, loc, 'ar', terms), []);
});

test('validateLocale accepts a protected term capitalised at the start of a sentence', () => {
  const en = { a: 'Next surah' };
  const terms = { surah: { ha: 'sura' } };
  assert.deepEqual(validateLocale(en, { a: 'Sura ta gaba' }, 'ha', terms), []);
  assert.equal(validateLocale(en, { a: 'Babi na gaba' }, 'ha', terms).length, 1);
});

test('validateLocale still checks a protected term inside a plural branch', () => {
  const en = { a: '{n, plural, one {# ayah} other {# ayat}}' };
  const terms = { ayah: { ha: 'aya' } };
  assert.equal(validateLocale(en, { a: '{n, plural, one {# baiti} other {# baitoci}}' }, 'ha', terms).length, 1);
  const en2 = { a: '{n, plural, one {ayah} other {ayat}}' };
  assert.equal(validateLocale(en2, { a: '{n, plural, one {baiti} other {baitoci}}' }, 'ha', terms).length, 1);
});

test('validateLocale checks capitalised and plural English forms of a protected term', () => {
  const terms = { surah: { ha: 'sur' }, khatmah: { ha: 'Khatmah' } };
  assert.equal(validateLocale({ a: 'Your Khatmah' }, { a: 'Saukarka' }, 'ha', terms).length, 1);
  assert.equal(validateLocale({ a: 'All surahs' }, { a: 'Duk babi' }, 'ha', terms).length, 1);
  assert.deepEqual(validateLocale({ a: 'All surahs' }, { a: 'Duk surori' }, 'ha', terms), []);
});
