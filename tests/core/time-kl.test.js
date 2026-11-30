import { test, assert } from '../mini.js';
import * as T from '../../js/core/time-kl.js';
import { ValidationError } from '../../js/core/errors.js';

test('KL: sempadan tengah malam (23:59:59 MYT vs 00:00 MYT)', () => {
  assert.deepEq([T.localDateOf('2026-11-30T15:59:59Z'), T.timeKL('2026-11-30T15:59:59Z')], ['2026-11-30', '23:59']);
  assert.deepEq([T.localDateOf('2026-11-30T16:00:00Z'), T.timeKL('2026-11-30T16:00:00Z')], ['2026-12-01', '00:00']);
});
test('KL: bukti pepijat V4 (toISOString UTC) berbanding monthKL', () => {
  const instant = '2026-11-30T16:30:00Z';
  assert.eq(new Date(instant).toISOString().slice(0, 7), '2026-11', 'kaedah V4 memberi bulan LEPAS');
  T.setClock(() => Date.parse(instant));
  try { assert.eq(T.monthKL(), '2026-12'); assert.eq(T.todayKL(), '2026-12-01'); } finally { T.resetClock(); }
});
test('KL: cap masa tanpa zon ditolak (samar-samar), dengan +08:00 diterima', () => {
  assert.throws(() => T.localDateOf('2026-12-01T00:00:00'), ValidationError);
  assert.eq(T.localDateOf('2026-12-01T00:00:00+08:00'), '2026-12-01');
  assert.eq(T.localDateOf('2026-11-30T23:59:00+07:00'), '2026-12-01');
});
test('KL: klToUtcIso dan legacyV4ToUtcIso', () => {
  assert.eq(T.klToUtcIso('2026-12-01', '00:00'), '2026-11-30T16:00:00.000Z');
  assert.eq(T.legacyV4ToUtcIso('2026-11-15 17:30'), '2026-11-15T09:30:00.000Z');
  assert.throws(() => T.legacyV4ToUtcIso('15/11/2026 5:30pm'), ValidationError);
  assert.throws(() => T.klToUtcIso('2026-02-30', '10:00'), ValidationError);
});
test('KL: pusingan balik klToUtcIso -> Intl untuk 3,000 tarikh/masa rawak', () => {
  let seed = 12345; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let i = 0; i < 3000; i++) {
    const d = T.addDays('2020-01-01', rnd(3000)); const hh = String(rnd(24)).padStart(2, '0'); const mm = String(rnd(60)).padStart(2, '0');
    const iso = T.klToUtcIso(d, `${hh}:${mm}`);
    assert.eq(T.localDateOf(iso), d, `tarikh ${d} ${hh}:${mm}`); assert.eq(T.timeKL(iso), `${hh}:${mm}`);
  }
});
test('Tarikh: addDays merentas bulan, tahun dan tahun lompat', () => {
  assert.eq(T.addDays('2026-11-30', 1), '2026-12-01'); assert.eq(T.addDays('2026-12-31', 1), '2027-01-01');
  assert.eq(T.addDays('2028-02-28', 1), '2028-02-29'); assert.eq(T.addDays('2027-03-01', -1), '2027-02-28');
});
test('Tarikh: weekdayOf, mondayOf, daysInMonth, addMonths', () => {
  assert.eq(T.weekdayOf('2026-11-22'), 0, 'Ahad'); assert.eq(T.weekdayOf('2026-11-23'), 1, 'Isnin');
  assert.eq(T.mondayOf('2026-11-22'), '2026-11-16'); assert.eq(T.mondayOf('2026-11-23'), '2026-11-23');
  assert.eq(T.daysInMonth('2028-02'), 29); assert.eq(T.daysInMonth('2027-02'), 28);
  assert.eq(T.addMonths('2026-11', 3), '2027-02'); assert.eq(T.addMonths('2026-01', -1), '2025-12');
});
test('Pengesahan: tarikh, bulan, masa', () => {
  assert.ok(T.isValidDate('2028-02-29')); assert.eq(T.isValidDate('2027-02-29'), false); assert.eq(T.isValidDate('2026-13-01'), false); assert.eq(T.isValidDate('2026-1-1'), false);
  assert.ok(T.isValidMonth('2026-12')); assert.eq(T.isValidMonth('2026-13'), false);
  assert.ok(T.isValidTime('00:00')); assert.ok(T.isValidTime('23:59')); assert.eq(T.isValidTime('24:00'), false); assert.eq(T.isValidTime('9:00'), false);
});
test('nowKL() mengikut jam yang disuntik', () => {
  T.setClock(() => Date.parse('2026-11-15T09:30:00Z'));
  try { const n = T.nowKL(); assert.deepEq([n.date, n.time, n.month], ['2026-11-15', '17:30', '2026-11']); } finally { T.resetClock(); }
});
test('formatDateMY dan monthName', () => { assert.eq(T.formatDateMY('2026-03-05'), '5 Mac 2026'); assert.eq(T.monthName('2026-12'), 'Disember'); });
