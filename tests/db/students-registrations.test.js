import { test, assert } from '../mini.js';
import { withDb, MON_WED, studentWithReg, rawAll } from '../helpers.js';
import { isUuid } from '../../js/core/ids.js';
const IDB = { needs: 'indexedDB' };

test('Pelajar: cipta, normalisasi telefon, medan dan atribut asas', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: '  Abu  ', phone: '012-345 6789' });
    assert.deepEq([s.name, s.phone, s.rev, s.deleted_at, s.archived_at], ['Abu', '60123456789', 1, null, null]); assert.ok(isUuid(s.id)); assert.eq(s.updated_by_device, db.deviceId);
    await assert.rejects(db.students.create({ name: '' }), 'VALIDATION'); await assert.rejects(db.students.create({ name: 'Ali', phone: 'abc' }), 'VALIDATION');
    const c = await db.counts(); assert.eq(c.students, 1); assert.eq(c.sync_outbox, 1, 'tiada baris outbox untuk tulisan yang gagal');
  });
}, IDB);

test('Pelajar: susunan senarai = siapa daftar dahulu', async () => {
  await withDb(async (db) => { for (const n of ['C', 'A', 'B']) await db.students.create({ name: n }); assert.deepEq((await db.students.list()).map((s) => s.name), ['C', 'A', 'B']); });
}, IDB);

test('Pelajar: kemas kini, kawalan rev (REV_MISMATCH) dan NOT_FOUND', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Abu' });
    const u = await db.students.update(s.id, { name: 'Abu Bakar' }, { expectedRev: 1 }); assert.deepEq([u.name, u.rev], ['Abu Bakar', 2]);
    await assert.rejects(db.students.update(s.id, { name: 'X' }, { expectedRev: 1 }), 'REV_MISMATCH'); assert.eq((await db.students.getById(s.id)).name, 'Abu Bakar');
    await assert.rejects(db.students.update('00000000-0000-4000-8000-000000000000', { name: 'X' }), 'NOT_FOUND');
  });
}, IDB);

test('Pelajar: arkib bukan padam; sejarah kekal; pulih', async () => {
  await withDb(async (db) => {
    const a = await db.students.create({ name: 'Abu' }); const b = await db.students.create({ name: 'Ali' });
    const r1 = await db.students.archive(a.id, 'berhenti'); const r2 = await db.students.archive(a.id); assert.eq(r2.rev, r1.rev, 'arkib berulang tidak mencipta semakan baharu');
    assert.deepEq((await db.students.list()).map((s) => s.name), ['Ali']); assert.deepEq((await db.students.list({ archived: 'only' })).map((s) => s.name), ['Abu']); assert.eq((await db.students.list({ archived: 'all' })).length, 2);
    assert.eq((await db.students.getById(a.id)).archive_reason, 'berhenti');
    await db.students.unarchive(a.id); assert.eq((await db.students.list()).length, 2); assert.eq(b.name, 'Ali');
  });
}, IDB);

test('Pelajar: padam = tombstone (baris kekal dalam pangkalan data); pulih', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Abu' }); await db.students.remove(s.id);
    assert.eq((await db.students.list({ archived: 'all' })).length, 0); assert.eq(await db.students.getById(s.id), null);
    const raw = await rawAll(db, 'students'); assert.eq(raw.length, 1); assert.ok(raw[0].deleted_at);
    await db.students.restore(s.id); assert.eq((await db.students.list()).length, 1);
  });
}, IDB);

test('Outbox: setiap tulisan = tepat satu operasi dengan base_rev/rev betul dan op_id unik', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Abu' }); await db.students.update(s.id, { name: 'Abu B' }); await db.students.archive(s.id); await db.students.remove(s.id);
    const ops = await db.pendingOutbox(); assert.eq(ops.length, 4);
    assert.deepEq(ops.map((o) => [o.base_rev, o.rev, o.op]), [[0, 1, 'upsert'], [1, 2, 'upsert'], [2, 3, 'upsert'], [3, 4, 'delete']]);
    assert.eq(new Set(ops.map((o) => o.op_id)).size, 4); assert.ok(ops.every((o) => o.entity === 'students' && o.entity_id === s.id && o.status === 'pending' && o.device_id === db.deviceId));
    assert.eq(ops[3].payload.rev, 4); assert.ok(ops[3].payload.deleted_at);
  });
}, IDB);

test('Pendaftaran: session_uid dikekalkan bagi sesi sama, baharu bagi sesi baharu', async () => {
  await withDb(async (db) => {
    const { s, reg } = await studentWithReg(db); assert.eq(reg.rev, 1); assert.ok(reg.sessions.every((x) => isUuid(x.session_uid)));
    const same = await db.registrations.set(s.id, '2026-11', MON_WED); assert.eq(same.rev, 2); assert.deepEq(same.sessions.map((x) => x.session_uid), reg.sessions.map((x) => x.session_uid));
    const ext = await db.registrations.set(s.id, '2026-11', [{ weekday: 1, start: '20:00', end: '21:00' }, { weekday: 3, start: '19:00', end: '19:30' }]);
    assert.eq(ext.sessions[0].session_uid, reg.sessions[0].session_uid, 'tamat diubah, uid kekal'); assert.ok(ext.sessions[1].session_uid !== reg.sessions[1].session_uid, 'mula diubah = sesi baharu');
  });
}, IDB);

test('Pendaftaran: pelajar tiada, sesi pendua, padam dan hidupkan semula', async () => {
  await withDb(async (db) => {
    await assert.rejects(db.registrations.set('00000000-0000-4000-8000-000000000000', '2026-11', MON_WED), 'NOT_FOUND'); assert.eq((await db.counts()).registrations, 0);
    const { s, reg } = await studentWithReg(db); const outbox = (await db.counts()).sync_outbox;
    await assert.rejects(db.registrations.set(s.id, '2026-11', [MON_WED[0], MON_WED[0]]), 'VALIDATION'); await assert.rejects(db.registrations.set(s.id, '2026-13', MON_WED), 'VALIDATION');
    assert.eq((await db.counts()).sync_outbox, outbox);
    await db.registrations.remove(s.id, '2026-11'); assert.eq((await db.registrations.listByMonth('2026-11')).length, 0); assert.eq(await db.registrations.get(s.id, '2026-11'), null);
    const back = await db.registrations.set(s.id, '2026-11', MON_WED); assert.eq(back.id, reg.id); assert.eq(back.deleted_at, null); assert.ok(back.rev > reg.rev);
  });
}, IDB);

test('Pendaftaran: salin bulan (uid baharu; tidak menimpa) dan sessionsOn mengikut hari KL', async () => {
  await withDb(async (db) => {
    const { s, reg } = await studentWithReg(db);
    assert.eq(await db.registrations.copyMonth('2026-11', '2026-12'), 1); const dec = await db.registrations.get(s.id, '2026-12');
    assert.ok(dec.sessions.every((d) => !reg.sessions.some((n) => n.session_uid === d.session_uid)), 'uid berbeza antara bulan'); assert.eq(await db.registrations.copyMonth('2026-11', '2026-12'), 0);
    assert.eq((await db.registrations.sessionsOn(s.id, '2026-11-23')).length, 1, 'Isnin'); assert.eq((await db.registrations.sessionsOn(s.id, '2026-11-24')).length, 0, 'Selasa');
    await assert.rejects(db.registrations.sessionsOn(s.id, '2026-02-30'), 'VALIDATION');
  });
}, IDB);
