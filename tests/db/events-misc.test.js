import { test, assert } from '../mini.js';
import { withDb, studentWithReg, rawAll } from '../helpers.js';
import { addDays } from '../../js/core/time-kl.js';
import { newId } from '../../js/core/ids.js';
const IDB = { needs: 'indexedDB' };

test('Sejarah bacaan: 600 peristiwa TIDAK dipotong (V4 menghad 15)', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Abu' }); const t0 = Date.now();
    for (let i = 0; i < 600; i++) await db.readingEvents.append(s.id, { surah: 2, ayah: (i % 286) + 1, note: `n${i}` });
    assert.eq(await db.readingEvents.countByStudent(s.id), 600); const all = await db.readingEvents.listByStudent(s.id); assert.eq(all.length, 600); assert.eq(all[0].note, 'n0'); assert.eq(all[599].note, 'n599');
    assert.ok(Date.now() - t0 < 30000, `lambat: ${Date.now() - t0} ms`);
  });
}, IDB);

test('Sejarah bacaan: tambah-sahaja; kemajuan terbitan; terkini; sempadan ayat; tarikh KL', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Abu' });
    await db.readingEvents.append(s.id, { surah: 1, ayah: 7, recordedAt: '2026-11-02T01:00:00Z' }); await db.readingEvents.append(s.id, { surah: 2, ayah: 120, recordedAt: '2026-11-03T01:00:00Z' });
    await db.readingEvents.append(s.id, { surah: 2, ayah: 80, recordedAt: '2026-11-04T01:00:00Z' }); const late = await db.readingEvents.append(s.id, { surah: 3, ayah: 5, recordedAt: '2026-11-30T16:30:00Z' });
    assert.deepEq(await db.readingEvents.progress(s.id), { 1: 7, 2: 120, 3: 5 }); assert.eq((await db.readingEvents.latest(s.id)).id, late.id); assert.eq(late.local_date, '2026-12-01');
    await assert.rejects(db.readingEvents.append(s.id, { surah: 1, ayah: 8 }), 'VALIDATION'); await assert.rejects(db.readingEvents.append(s.id, { surah: 2, ayah: 287 }), 'VALIDATION');
    assert.throws(() => db.readingEvents.softDelete(late.id), 'EVENTS_APPEND_ONLY'); assert.throws(() => db.readingEvents.restore(late.id), 'EVENTS_APPEND_ONLY');
    const id = newId(); await db.readingEvents.append(s.id, { surah: 1, ayah: 1, id }); await assert.rejects(db.readingEvents.append(s.id, { surah: 1, ayah: 2, id }), 'DUPLICATE_ID');
    assert.eq(await db.readingEvents.latest('00000000-0000-4000-8000-000000000000'), null);
  });
}, IDB);

test('Nota harian: upsert, tiada perubahan = tiada semakan, edit, padam, 40 nota tidak dipotong (V4 menghad 25)', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Abu' }); const a = await db.dailyNotes.upsert(s.id, '2026-11-23', 'Ulang mad'); assert.eq(a.rev, 1);
    assert.eq((await db.dailyNotes.upsert(s.id, '2026-11-23', '  Ulang mad ')).rev, 1, 'teks sama (selepas trim)'); assert.eq((await db.dailyNotes.upsert(s.id, '2026-11-23', 'Ulang idgham')).rev, 2);
    assert.eq(await db.dailyNotes.upsert(s.id, '2026-11-23', '   '), null); assert.eq(await db.dailyNotes.get(s.id, '2026-11-23'), null);
    for (let i = 0; i < 40; i++) await db.dailyNotes.upsert(s.id, addDays('2026-10-01', i), `nota ${i}`); assert.eq((await db.dailyNotes.listByStudent(s.id)).length, 40);
    await assert.rejects(db.dailyNotes.upsert(s.id, '2026-11-24', 'x'.repeat(2001)), 'VALIDATION');
  });
}, IDB);

test('Kelas ganti: mesti sesi berdaftar; idempoten; jadual, siap, batal dan cipta semula', async () => {
  await withDb(async (db) => {
    const { s, reg } = await studentWithReg(db); const u = reg.sessions[0].session_uid;
    await assert.rejects(db.makeups.create(s.id, '2026-11-24', u), 'SESSION_NOT_REGISTERED');
    const m = await db.makeups.create(s.id, '2026-11-23', u); assert.deepEq([m.status, m.scheduled_date], ['pending', null]); assert.eq((await db.makeups.create(s.id, '2026-11-23', u)).id, m.id);
    assert.eq((await db.makeups.listPending()).length, 1); await assert.rejects(db.makeups.schedule(m.id, { date: '2026-11-28', start: '15:00', end: '14:00' }), 'VALIDATION');
    const sc = await db.makeups.schedule(m.id, { date: '2026-11-28', start: '15:00', end: '15:30' }); assert.deepEq([sc.status, sc.scheduled_date], ['scheduled', '2026-11-28']); assert.eq((await db.makeups.listPending()).length, 0);
    const done = await db.makeups.complete(m.id, newId()); assert.eq(done.status, 'done'); await db.makeups.cancel(m.id); const re = await db.makeups.create(s.id, '2026-11-23', u); assert.deepEq([re.id === m.id, re.status], [true, 'pending']);
  });
}, IDB);

test('Cuti kelas: tambah, nama sama idempoten, buang, tambah semula, julat', async () => {
  await withDb(async (db) => {
    const h = await db.classHolidays.add('2026-12-25', 'Cuti Krismas'); assert.eq((await db.classHolidays.add('2026-12-25', 'Cuti Krismas')).rev, h.rev); assert.eq((await db.classHolidays.add('2026-12-25', 'Cuti kelas')).rev, 2);
    await db.classHolidays.add('2026-12-31', 'Tahun baru'); assert.deepEq((await db.classHolidays.list({ from: '2026-12-26' })).map((x) => x.local_date), ['2026-12-31']);
    await db.classHolidays.remove('2026-12-25'); assert.eq(await db.classHolidays.get('2026-12-25'), null); assert.eq(await db.classHolidays.remove('2026-12-25'), null);
    const back = await db.classHolidays.add('2026-12-25', 'Cuti'); assert.eq(back.id, h.id); assert.eq(back.deleted_at, null);
  });
}, IDB);

test('Uzur: topik tersusun; tanda/batal/tanda semula; rujukan tidak wujud ditolak', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Siti' }); const t1 = await db.uzurTopics.add({ title: 'Kisah Nabi Adam a.s.', kind: 'kisah_quran' }); const t2 = await db.uzurTopics.add({ title: 'Hijrah', kind: 'sirah' });
    assert.deepEq([t1.sort, t2.sort], [1, 2]); await assert.rejects(db.uzurTopics.add({ title: 'x', kind: 'lain' }), 'VALIDATION');
    assert.eq(await db.uzurProgress.toggle(s.id, t1.id, '2026-11-23'), true); assert.eq((await db.uzurProgress.listByStudent(s.id)).length, 1);
    assert.eq(await db.uzurProgress.toggle(s.id, t1.id, '2026-11-24'), false); assert.eq((await db.uzurProgress.listByStudent(s.id)).length, 0);
    assert.eq(await db.uzurProgress.toggle(s.id, t1.id, '2026-11-25'), true); assert.eq((await db.uzurProgress.listByStudent(s.id))[0].done_local_date, '2026-11-25');
    await assert.rejects(db.uzurProgress.toggle(s.id, newId(), '2026-11-23'), 'NOT_FOUND'); await db.uzurTopics.update(t2.id, { title: 'Peristiwa Hijrah' }); await db.uzurTopics.remove(t1.id);
    assert.deepEq((await db.uzurTopics.list()).map((x) => x.title), ['Peristiwa Hijrah']);
  });
}, IDB);

test('Tetapan: get/set/remove, rev naik, outbox guna kunci sebagai entity_id', async () => {
  await withDb(async (db) => {
    assert.eq(await db.settings.get('tema', 'cerah'), 'cerah'); await db.settings.set('tema', 'gelap'); const r = await db.settings.set('tema', 'cerah2');
    assert.deepEq([r.rev, await db.settings.get('tema')], [2, 'cerah2']); assert.eq(await db.settings.remove('tema'), true); assert.eq(await db.settings.get('tema', 'x'), 'x'); assert.eq(await db.settings.remove('tema'), false);
    const ops = await db.pendingOutbox(); assert.ok(ops.length === 3 && ops.every((o) => o.entity === 'settings' && o.entity_id === 'tema'));
  });
}, IDB);

test('Stor tempatan sahaja (log ralat) tidak menulis outbox dan dipangkas kepada 500', async () => {
  await withDb(async (db) => {
    const before = (await db.counts()).sync_outbox; for (let i = 0; i < 520; i++) await db.appLog.append({ level: 'error', msg: `e${i}` });
    const log = await db.appLog.list(); assert.eq(log.length, 500); assert.eq(log[0].msg, 'e20'); assert.eq((await db.counts()).sync_outbox, before);
  });
}, IDB);

test('Integriti: tiada API padam fizikal; baris tombstone kekal dan outbox mengikuti', async () => {
  await withDb(async (db) => {
    const { s, reg } = await studentWithReg(db); await db.attendance.tick(s.id, '2026-11-23', reg.sessions[0].session_uid); await db.attendance.untick(s.id, '2026-11-23', reg.sessions[0].session_uid);
    await db.students.remove(s.id); const rows = { students: await rawAll(db, 'students'), attendance: await rawAll(db, 'attendance') };
    assert.deepEq([rows.students.length, rows.attendance.length], [1, 1]); assert.ok(rows.students[0].deleted_at && rows.attendance[0].deleted_at);
    const c = await db.counts(); assert.ok(c.sync_outbox >= 5); assert.eq(c.payments, 0);
    for (const name of Object.getOwnPropertyNames(Object.getPrototypeOf(db.students))) assert.ok(!/^hard|^purge|^destroy/i.test(name), name);
  });
}, IDB);
