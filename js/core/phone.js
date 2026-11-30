import { ValidationError } from './errors.js';

export function normalizePhoneMY(value) {
  if (value == null || String(value).trim() === '') return null;
  const text = String(value).trim().replace(/[\s().-]/g, '');
  const number = text.replace(/^(?:\+60|0060|60)0?/, '60').replace(/^0/, '60');
  if (!/^60[1-9]\d{7,9}$/.test(number)) {
    throw new ValidationError([{ field: 'phone', msg: 'Nombor telefon Malaysia tidak sah.' }]);
  }
  return number;
}
