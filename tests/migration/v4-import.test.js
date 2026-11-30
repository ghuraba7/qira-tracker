import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectV4 } from '../../js/migration/v4-import.js';

const base = () => ({
  versi: 'V4', tarikh: '2026-11-30', S: { students: [], paid: {}, fee: 100 }, att: { '2026-11': {} },
});
const inspect = (input) => inspectV4(JSON.stringify(input));

test('sandaran kosong mengekalkan lalai pemberitahuan dan yuran V5', async () => {
  const report = await inspect(base());
  assert.equal(report.status, 'lulus');
  assert.equal(report.counts.pelajar, 0);
  assert.deepEqual(report.staging.settings, [{ key: 'notify', value: true }]);
  assert.equal(report.yuranBulananSen, 10000);
  assert.match(report.checksums.staging, /^[0-9a-f]{64}$/);
});

test('staging memelihara tetapan, cuti dan topik tanpa kunci PIN', async () => {
  const input = base();
  Object.assign(input.S, { notify: false, pinh: 'SYNTHETIC', fee: 200,
    hol: { '2026-12-01': 'Cuti' }, uz: [{ id: 'u1', t: 'Topik contoh', k: 'Sirah' }] });
  const report = await inspect(input);
  assert.equal(report.status, 'lulus');
  assert.equal(report.staging.settings[0].value, false);
  assert.equal(report.staging.holidays[0].local_date, '2026-12-01');
  assert.equal(report.staging.uzur_topics[0].kind, 'sirah');
  assert.equal(report.pinV4Dikecualikan, true);
  assert.equal(report.yuranBulananSen, 10000);
  assert.ok(!JSON.stringify(report).includes('SYNTHETIC'));
});

test('susunan kunci fail tidak mengubah checksum staging', async () => {
  const input = base();
  input.S.hol = { '2026-12-02': 'B', '2026-12-01': 'A' };
  const first = await inspect(input);
  input.S.hol = { '2026-12-01': 'A', '2026-12-02': 'B' };
  const second = await inspect(input);
  assert.deepEqual(first.checksums, second.checksums);
});

test('kehadiran yatim dikesan walaupun senarai pelajar kosong', async () => {
  const input = base();
  input.att['2026-11']['2026-11-30'] = { a: '20:00' };
  const report = await inspect(input);
  assert.equal(report.status, 'perlu_semakan');
  assert.equal(report.counts.kehadiran, 1);
  assert.equal(report.staging, null);
  assert.ok(report.issues.some(issue => issue.includes('pelajar yang tiada')));
});

test('bayaran berganda dan rekod pelajar ditahan untuk semakan', async () => {
  const input = base();
  input.S.students = [{ id: 'a', name: 'Sintetik' }];
  input.S.paid['2026-11'] = ['a', 'a'];
  const report = await inspect(input);
  assert.equal(report.counts.bayaran, 2);
  assert.equal(report.status, 'perlu_semakan');
  assert.ok(report.issues.some(issue => issue.includes('bayaran berganda')));
  assert.ok(!JSON.stringify(report).includes('Sintetik'));
});

test('format rosak, versi lain dan eksport tanpa kehadiran ditolak', async () => {
  await assert.rejects(inspectV4('{'));
  await assert.rejects(inspect({ ...base(), versi: 'V3' }));
  const input = base();
  delete input.att;
  await assert.rejects(inspect(input));
});

test('bekas kehadiran bulan yang kosong diterima, medan pilihan rosak ditahan', async () => {
  const input = base();
  input.S.notify = 'false';
  const report = await inspect(input);
  assert.equal(report.counts.kehadiran, 0);
  assert.equal(report.status, 'perlu_semakan');
});
