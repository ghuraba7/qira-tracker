import { test, assert } from '../mini.js';
import { sha1, toHex } from '../../js/core/sha1.js';
import { newId, uuidV5, isUuid, det, receiptNo } from '../../js/core/ids.js';
const enc = (s) => new TextEncoder().encode(s);

// Vektor di bawah dijana oleh implementasi BEBAS (Python hashlib/uuid), bukan oleh kod ini.
test('SHA-1: vektor piawai (abc, kosong, fox, 1000 x a)', () => {
  assert.eq(toHex(sha1(enc('abc'))), 'a9993e364706816aba3e25717850c26c9cd0d89d');
  assert.eq(toHex(sha1(enc(''))), 'da39a3ee5e6b4b0d3255bfef95601890afd80709');
  assert.eq(toHex(sha1(enc('The quick brown fox jumps over the lazy dog'))), '2fd4e1c67a2d28fced849ee1bb76e7391b93eb12');
  assert.eq(toHex(sha1(enc('a'.repeat(1000)))), '291e9a6c66994949b57ba5e650361e98fc36b1ba');
});
test('UUID v5: vektor DNS python.org (rujukan Python)', () => {
  assert.eq(uuidV5('python.org', '6ba7b810-9dad-11d1-80b4-00c04fd430c8'), '886313e1-3b8a-5372-9b90-0c9aee199e5d');
});
test('UUID v5: vektor ruang nama pemasangan V5 baharu (Python)', () => {
  assert.eq(uuidV5('att:s1:2026-11-30:u1'), 'fb0b1940-f761-51ab-be7d-4e1bc10e269b');
  assert.eq(uuidV5('pay:abc:2026-11:1'), 'b18ed697-9b93-52bf-bc72-be074aa22b32');
  assert.eq(uuidV5('void:xyz'), '1e7aedf5-7c3e-504b-82da-4a0c471e3b06');
  assert.eq(uuidV5('reg:s:2026-11'), '9b0017eb-376d-5cc9-9721-958b0fa7d611');
});
test('newId: format UUID v4 sah dan 20,000 ID unik', () => {
  const s = new Set(); for (let i = 0; i < 20000; i++) { const id = newId(); assert.ok(isUuid(id), id); assert.eq(id[14], '4'); s.add(id); }
  assert.eq(s.size, 20000);
});
test('ID deterministik: sama untuk input sama, berbeza untuk input berbeza', () => {
  const a = det.payment('S1', '2026-11', 1);
  assert.eq(a, det.payment('S1', '2026-11', 1));
  assert.ok(a !== det.payment('S1', '2026-11', 2) && a !== det.payment('S2', '2026-11', 1) && a !== det.payment('S1', '2026-12', 1));
  assert.ok(det.voidOf(a) !== a);
  assert.ok(det.attendance('S', '2026-11-23', 'U1') !== det.attendance('S', '2026-11-23', 'U2'), 'sesi berbeza pada hari sama');
});
test('isUuid menolak nilai bukan UUID', () => {
  for (const v of ['', 'abc', null, undefined, 123, '66b2a94b-605c-5987-94b0-a4d5900dcd4', 'zzzzzzzz-605c-5987-94b0-a4d5900dcd4e']) assert.eq(isUuid(v), false, String(v));
});
test('receiptNo: format dan konsisten daripada ID', () => {
  const id = 'b18ed697-9b93-52bf-bc72-be074aa22b32';
  assert.eq(receiptNo('2026-11', 1, id), 'RY202611-1-B18ED6');
});

