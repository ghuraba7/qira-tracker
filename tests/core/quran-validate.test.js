import { test, assert } from '../mini.js';
import { AYAH_COUNTS } from '../../js/core/quran-meta.js';
import { validateRow } from '../../js/core/validate.js';
import { ValidationError } from '../../js/core/errors.js';
import { newId } from '../../js/core/ids.js';

test('Quran: 114 surah, jumlah 6,236 ayat, nilai rujukan', () => {
  assert.eq(AYAH_COUNTS.length, 114); assert.eq(AYAH_COUNTS.reduce((a, b) => a + b, 0), 6236);
  assert.deepEq([AYAH_COUNTS[0], AYAH_COUNTS[1], AYAH_COUNTS[8], AYAH_COUNTS[35], AYAH_COUNTS[113]], [7, 286, 129, 83, 6]);
});
const base = () => ({ id: newId(), rev: 1, created_at: '2026-11-02T01:00:00.000Z', updated_at: '2026-11-02T01:00:00.000Z', deleted_at: null, updated_by_device: newId() });
const ev = (o) => ({ ...base(), student_id: newId(), surah: 2, ayah: 286, record_type: 'tahsin', note: '', recorded_at: '2026-11-02T01:00:00.000Z', local_date: '2026-11-02', source: 'app', ...o });
test('Pengesahan: sempadan ayat bacaan (1:7 sah, 1:8 tidak, 2:286 sah, 2:287 tidak, 115 tidak)', () => {
  validateRow('reading_events', ev({ surah: 1, ayah: 7 })); validateRow('reading_events', ev({}));
  for (const o of [{ surah: 1, ayah: 8 }, { surah: 2, ayah: 287 }, { surah: 115, ayah: 1 }, { surah: 1, ayah: 0 }, { record_type: 'xyz' }, { source: 'lain' }]) assert.throws(() => validateRow('reading_events', ev(o)), ValidationError, JSON.stringify(o));
});
const pay = (o) => ({ ...base(), student_id: newId(), month: '2026-11', seq: 1, type: 'bayar', amount_sen: 10000, paid_at: '2026-11-15T09:30:00.000Z', paid_local_date: '2026-11-15', paid_local_time: '17:30', receipt_no: 'RY202611-1-ABCDEF', void_of: null, void_reason: null, ...o });
test('Pengesahan: peraturan lejar bayaran (tanda jumlah, sebab pembatalan wajib)', () => {
  validateRow('payments', pay({}));
  validateRow('payments', pay({ type: 'batal', amount_sen: -10000, void_of: newId(), void_reason: 'Salah rekod' }));
  for (const o of [{ amount_sen: 0 }, { amount_sen: -100 }, { amount_sen: 1.5 }, { type: 'batal', amount_sen: 10000, void_of: newId(), void_reason: 'abc' }, { type: 'batal', amount_sen: -10000, void_of: null, void_reason: 'sebab' }, { type: 'batal', amount_sen: -10000, void_of: newId(), void_reason: '' }, { month: '2026-13' }, { paid_at: '2026-11-15 17:30' }, { void_of: newId() }]) assert.throws(() => validateRow('payments', pay(o)), ValidationError, JSON.stringify(o));
});
test('Pengesahan: pendaftaran menolak sesi pendua dan masa terbalik', () => {
  const reg = (sessions) => ({ ...base(), student_id: newId(), month: '2026-11', sessions });
  const s = (o) => ({ session_uid: newId(), weekday: 1, start: '20:00', end: '20:30', ...o });
  validateRow('registrations', reg([s({}), s({ weekday: 3 })]));
  assert.throws(() => validateRow('registrations', reg([s({}), s({})])), ValidationError);
  assert.throws(() => validateRow('registrations', reg([s({ end: '19:00' })])), ValidationError);
  assert.throws(() => validateRow('registrations', reg([])), ValidationError);
  assert.throws(() => validateRow('registrations', reg([s({ weekday: 7 })])), ValidationError);
});
test('Pengesahan: pelajar dan kehadiran', () => {
  const st = (o) => ({ ...base(), name: 'Abu', phone: null, archived_at: null, archive_reason: null, ...o });
  validateRow('students', st({})); validateRow('students', st({ phone: '60123456789' }));
  for (const o of [{ name: '' }, { name: ' Abu' }, { name: 'x'.repeat(121) }, { phone: '12-3' }, { rev: 0 }, { id: 'bukan-uuid' }, { deleted_at: 'semalam' }]) assert.throws(() => validateRow('students', st(o)), ValidationError, JSON.stringify(o));
  const at = (o) => ({ ...base(), student_id: newId(), local_date: '2026-11-23', session_uid: newId(), status: 'hadir', ticked_at: '2026-11-23T12:00:00.000Z', makeup_id: null, ...o });
  validateRow('attendance', at({})); validateRow('attendance', at({ status: 'tak_hadir', ticked_at: null }));
  assert.throws(() => validateRow('attendance', at({ ticked_at: null })), ValidationError);
  assert.throws(() => validateRow('attendance', at({ status: 'tak_hadir' })), ValidationError);
  assert.throws(() => validateRow('attendance', at({ local_date: '2026-02-30' })), ValidationError);
});
