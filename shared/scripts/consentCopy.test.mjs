import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// What the server keeps about a child (docs/PRIVACY.md). Consent that leaves one out is not consent.
const KEPT = {
  en: ['nickname', 'age band', 'reading level and goal', 'progress', 'sign-in name', 'PIN', 'devices', 'Quran Lock', 'permission'],
  ha: ['laƙabi', 'rukunin shekaru', 'matakin karatunsa', 'ci gaban', 'sunan shiga', 'PIN', "na'urorin", "Makullin Alƙur'ani", 'izini'],
  ar: ['لقب', 'فئة عمرية', 'مستواه', 'تقدّمه', 'اسم الدخول', 'PIN', 'الأجهزة', 'قفل القرآن', 'الأذونات'],
};

for (const [lang, kept] of Object.entries(KEPT)) {
  test(`the ${lang} consent text names everything kept about a child`, () => {
    const all = JSON.parse(readFileSync(new URL(`../strings/${lang}.json`, import.meta.url), 'utf8'));
    for (const item of kept) assert.ok(all.family.consentKept.includes(item), `${lang} leaves out ${item}`);
  });
}
