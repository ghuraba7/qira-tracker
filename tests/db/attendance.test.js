import { test, assert } from '../mini.js';
import { withDb, withDbs, MON_WED, studentWithReg, copyRows, rawAll } from '../helpers.js';
import { newId } from '../../js/core/ids.js';
const IDB = { needs: 'indexedDB' };
const MON = '2026-11-23', WED = '2026-11-25';

test('Kehadiran: tick sesi berdaftar; tick berulang idempoten (tiada rekod/outbox baharu)', async () => {
  await withDb(async (db) => {
    const { s, reg } = await studentWithReg(db); const u = reg.sessions[0].session_uid;
    const a = await db.attendance.tick(s.id, MON, u, { tickedAt: '2026-11-23T12:05:00Z' }); assert.deepEq([a.created, a.changed, a.record.status, a.record.ticked_at], [true, true, 'hadir', '2026-11-23T12:05:00.000Z']);
    const ob = (await db.counts()).sync_outbox; const b = await db.attendance.tick(s.id, MON, u);
    assert.deepEq([b.created, b.changed, b.record.id === a.record.id], [false, false, true]); assert.eq((await db.counts()).sync_outbox, ob); assert.eq((await db.counts()).attendance, 1);
  });
}, IDB);

test('Kehadiran: LEBIH DARIPADA SATU SESI SEHARI = rekod berasingan', async () => {
  await withDb(async (db) => {
    const sessions = [{ weekday: 1, start: '08:00', end: '08:30' }, { weekday: 1, start: '20:00', end: '20:30' }];
    const { s, reg } = await studentWithReg(db, { sessions });
    await db.attendance.tick(s.id, MON, reg.sessions[0].session_uid); await db.attendance.tick(s.id, MON, reg.sessions[1].session_uid);
    const rows = await db.attendance.listByDate(MON); assert.eq(rows.length, 2); assert.eq(new Set(rows.map((r) => r.session_uid)).size, 2);
    await db.attendance.untick(s.id, MON, reg.sessions[0].session_uid); assert.eq((await db.attendance.listByDate(MON)).length, 1, 'sesi lain tidak terjejas');
  });
}, IDB);

test('Kehadiran: sesi tidak berdaftar atau hari salah ditolak (SESSION_NOT_REGISTERED)', async () => {
  await withDb(async (db) => {
    const { s, reg } = await studentWithReg(db); const u = reg.sessions[0].session_uid;
    await assert.rejects(db.attendance.tick(s.id, MON, newId()), 'SESSION_NOT_REGISTERED'); await assert.rejects(db.attendance.tick(s.id, '2026-11-24', u), 'SESSION_NOT_REGISTERED');
    await assert.rejects(db.attendance.tick(s.id, '2026-12-07', u), 'SESSION_NOT_REGISTERED', 'bulan tanpa pendaftaran'); await assert.rejects(db.attendance.tick(s.id, '2026-02-30', u), 'VALIDATION');
    assert.eq((await db.counts()).attendance, 0);
  });
}, IDB);

test('Kehadiran: batal tick = tombstone; tick semula menghidupkan rekod yang sama (rev naik)', async () => {
  await withDb(async (db) => {
    const { s, reg } = await studentWithReg(db); const u = reg.sessions[0].session_uid;
    const a = await db.attendance.tick(s.id, MON, u); assert.eq(await db.attendance.untick(s.id, MON, u), true); assert.eq(await db.attendance.untick(s.id, MON, u), false);
    assert.eq(await db.attendance.get(s.id, MON, u), null); const b = await db.attendance.tick(s.id, MON, u);
    assert.deepEq([b.record.id === a.record.id, b.record.rev, b.created], [true, 3, false]); assert.eq(b.record.deleted_at, null);
  });
}, IDB);

test('Kehadiran: tak hadir lalu ditukar hadir; ganti (makeup_id) tanpa pendaftaran pada tarikh itu', async () => {
  await withDb(async (db) => {
    const { s, reg } = await studentWithReg(db); const u = reg.sessions[0].session_uid;
    const ab = await db.attendance.markAbsent(s.id, MON, u); assert.deepEq([ab.record.status, ab.record.ticked_at], ['tak_hadir', null]);
    const ok = await db.attendance.tick(s.id, MON, u); assert.deepEq([ok.record.status, ok.record.rev, ok.changed], ['hadir', 2, true]);
    const mk = newId(); const g = await db.attendance.tick(s.id, '2026-11-28', u, { makeupId: mk }); assert.eq(g.record.makeup_id, mk);
  });
}, IDB);

test('Kehadiran: senarai ikut tarikh dan julat pelajar', async () => {
  await withDb(async (db) => {
    const { s, reg } = await studentWithReg(db); const [u1, u2] = reg.sessions.map((x) => x.session_uid);
    await db.attendance.tick(s.id, MON, u1); await db.attendance.tick(s.id, WED, u2); await db.attendance.tick(s.id, '2026-11-30', u1);
    assert.eq((await db.attendance.listByStudent(s.id)).length, 3); assert.deepEq((await db.attendance.listByStudent(s.id, { from: '2026-11-24', to: '2026-11-30' })).map((r) => r.local_date), [WED, '2026-11-30']);
  });
}, IDB);

test('Dua peranti offline: tick yang sama menghasilkan ID sama dan tidak berganda selepas segerak', async () => {
  await withDbs(async (A, B) => {
    const { s } = await studentWithReg(A); await copyRows(A, B, 'students'); await copyRows(A, B, 'registrations');
    const u = (await A.registrations.get(s.id, '2026-11')).sessions[0].session_uid;
    const ra = await A.attendance.tick(s.id, MON, u, { tickedAt: '2026-11-23T12:00:00Z' }); const rb = await B.attendance.tick(s.id, MON, u, { tickedAt: '2026-11-23T12:01:00Z' });
    assert.eq(ra.record.id, rb.record.id); await copyRows(A, B, 'attendance'); await copyRows(B, A, 'attendance');
    assert.eq((await rawAll(A, 'attendance')).length, 1); assert.eq((await rawAll(B, 'attendance')).length, 1);
  });
}, IDB);
