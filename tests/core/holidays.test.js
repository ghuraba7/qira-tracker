import { test, assert } from '../mini.js';
import { readJson } from '../env.js';
import { validateHolidayData, buildHolidayIndex } from '../../js/core/holidays.js';
import { ValidationError } from '../../js/core/errors.js';

test('Cuti: fail data sah mengikut skema (tarikh, sumber, pendua, status pengesahan)', async () => {
  const d = await readJson('data/holidays-my.json'); validateHolidayData(d);
  assert.deepEq(Object.keys(d.tahun), ['2026', '2027']);
});
test('Cuti: tarikh tetap kebangsaan betul setiap tahun (Pekerja, Kebangsaan, Malaysia, Krismas)', async () => {
  const ix = buildHolidayIndex(await readJson('data/holidays-my.json'));
  for (const y of ['2026', '2027']) for (const [md, name] of [['05-01', 'Hari Pekerja'], ['08-31', 'Hari Kebangsaan'], ['09-16', 'Hari Malaysia'], ['12-25', 'Hari Krismas']]) {
    assert.ok(ix.publicOn(`${y}-${md}`).some((h) => h.name === name), `${y}-${md} ${name}`);
  }
});
test('Cuti: kandungan 2026 untuk Johor (tarikh disemak silang dengan jadual rasmi)', async () => {
  const ix = buildHolidayIndex(await readJson('data/holidays-my.json'));
  const at = (d) => ix.publicOn(d).map((h) => h.name);
  assert.ok(at('2026-02-01').includes('Hari Thaipusam')); assert.ok(at('2026-02-19').includes('Awal Ramadan'));
  assert.ok(at('2026-03-23').includes('Hari Keputeraan Sultan Johor')); assert.ok(at('2026-07-21').includes('Hari Hol Almarhum Sultan Iskandar'));
  assert.ok(at('2026-05-31').includes('Hari Wesak')); assert.ok(at('2026-06-01').includes('Hari Keputeraan YDP Agong'));
  assert.eq(ix.isPublicHoliday('2026-01-01'), false, '1 Jan bukan cuti di Johor');
});
test('Cuti ganti dikira mengikut peraturan (hari Ahad -> hari berikutnya bukan cuti)', async () => {
  const ix = buildHolidayIndex(await readJson('data/holidays-my.json'));
  const gantiOn = (d) => ix.publicOn(d).filter((h) => h.kind === 'ganti').map((h) => h.ganti_untuk);
  assert.deepEq(gantiOn('2026-02-02'), ['2026-02-01']); assert.deepEq(gantiOn('2026-11-09'), ['2026-11-08']);
  assert.deepEq(gantiOn('2026-03-24'), ['2026-03-22'], '23 Mac sudah cuti -> 24 Mac');
  assert.deepEq(gantiOn('2026-06-02'), ['2026-05-31'], '1 Jun sudah cuti -> 2 Jun');
  assert.deepEq(gantiOn('2027-02-09'), ['2027-02-07']);
});
test('Cuti sekolah dan status pengesahan dinyatakan jujur', async () => {
  const ix = buildHolidayIndex(await readJson('data/holidays-my.json'));
  assert.deepEq(ix.schoolOn('2026-12-10'), ['Cuti Akhir Persekolahan']); assert.deepEq(ix.schoolOn('2026-06-01'), ['Cuti Pertengahan Tahun']); assert.deepEq(ix.schoolOn('2026-04-15'), []);
  assert.eq(ix.verification('2026').status, 'rasmi'); assert.eq(ix.verification('2027').status, 'separa');
});
test('Cuti: data rosak ditolak dengan sebab yang jelas', async () => {
  const good = await readJson('data/holidays-my.json'); const clone = () => JSON.parse(JSON.stringify(good));
  const cases = [
    (d) => { d.schema = 2; }, (d) => { d.tahun['2026'].awam[0].date = '2026-02-30'; }, (d) => { d.tahun['2026'].awam[1].date = d.tahun['2026'].awam[0].date; },
    (d) => { d.tahun['2026'].awam[0].date = '2027-02-01'; }, (d) => { d.tahun['2026'].awam[0].sumber = ['tiada-sumber']; }, (d) => { d.tahun['2026'].pengesahan.status = 'mungkin'; },
    (d) => { d.tahun['2026'].sekolah[0].hingga = '2026-01-01'; }, (d) => { delete d.tahun; },
  ];
  for (const [i, mut] of cases.entries()) { const d = clone(); mut(d); assert.throws(() => validateHolidayData(d), ValidationError, `kes ${i}`); }
});

