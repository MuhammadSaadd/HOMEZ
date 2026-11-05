// Database prefilter variants must include the hamza / ta marbuta spellings used in product names.
import assert from 'node:assert/strict';
import { arabicSpellingForms } from '../src/lib/server/storefrontSearchPatterns';

assert.ok(arabicSpellingForms('اوكا').includes('أوكا'), 'bare alef -> alef with hamza');
assert.ok(arabicSpellingForms('ماكينه قهوه').includes('ماكينة قهوة'), 'final ه -> ة');
assert.ok(arabicSpellingForms('مكوا').length >= 0, 'no crash on short words');
assert.ok(!arabicSpellingForms('الخلاط').some((v) => v.startsWith('أل')), 'definite article untouched');
assert.deepEqual(arabicSpellingForms('braun'), [], 'no forms for Latin text');
console.log('search variants ok');
