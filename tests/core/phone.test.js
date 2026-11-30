import { test, assert } from '../mini.js';
import { normalizePhoneMY } from '../../js/core/phone.js';
import { ValidationError } from '../../js/core/errors.js';
test('Telefon: format biasa Malaysia', () => {
  for (const [i, o] of [['012-345 6789', '60123456789'], ['+60 12-345 6789', '60123456789'], ['0123456789', '60123456789'], ['60123456789', '60123456789'], ['0060123456789', '60123456789'], ['(012) 345.6789', '60123456789'], ['+60 012-345 6789', '60123456789']]) assert.eq(normalizePhoneMY(i), o, i);
});
test('Telefon: kosong -> null; tidak sah -> ValidationError', () => {
  assert.eq(normalizePhoneMY(''), null); assert.eq(normalizePhoneMY(null), null); assert.eq(normalizePhoneMY('   '), null);
  for (const bad of ['abc', '12-34', '0123abc789', '1'.repeat(16)]) assert.throws(() => normalizePhoneMY(bad), ValidationError, bad);
});
