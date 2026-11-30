import { test, assert } from '../mini.js';
import { withDb, withDbs, copyRows, rawAll } from '../helpers.js';
import { MONTHLY_FEE_SEN } from '../../js/core/constants.js';
import { det } from '../../js/core/ids.js';
const IDB = { needs: 'indexedDB' };
const M = '2026-11';

test('Bayaran: rekod jumlah sebenar, tarikh/masa KL, no. resit; bulan sama tidak direkod dua kali', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Abu' });
    const a = await db.payments.recordPayment(s.id, M, { paidAt: '2026-11-15T09:30:00Z' }); const p = a.payment;
    assert.deepEq([a.created, p.type, p.amount_sen, p.seq, p.paid_local_date, p.paid_local_time], [true, 'bayar', MONTHLY_FEE_SEN, 1, '2026-11-15', '17:30']);
    assert.ok(/^RY202611-1-[0-9A-F]{6}$/.test(p.receipt_no), p.receipt_no); assert.eq(p.amount_sen, 10000, 'RM100 tetap');
    const b = await db.payments.recordPayment(s.id, M); assert.deepEq([b.created, b.payment.id === p.id], [false, true]); assert.eq((await db.counts()).payments, 1);
    const st = await db.payments.statusFor(s.id, M); assert.deepEq([st.paid, st.net_sen, st.history.length], [true, 10000, 1]);
  });
}, IDB);

test('Bayaran: tarikh tempatan KL diterbitkan daripada cap masa UTC (sempadan tengah malam)', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Abu' }); const p = (await db.payments.recordPayment(s.id, '2026-12', { paidAt: '2026-11-30T16:30:00Z' })).payment;
    assert.deepEq([p.paid_local_date, p.paid_local_time], ['2026-12-01', '00:30']);
  });
}, IDB);

test('Bayaran: dua panggilan SERENTAK menghasilkan tepat satu bayaran', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Abu' });
    const r = await Promise.all([db.payments.recordPayment(s.id, M), db.payments.recordPayment(s.id, M), db.payments.recordPayment(s.id, M)]);
    assert.eq(r.filter((x) => x.created).length, 1); assert.eq((await db.counts()).payments, 1); assert.eq(new Set(r.map((x) => x.payment.id)).size, 1);
  });
}, IDB);

test('Bayaran: input tidak sah ditolak tanpa menulis apa-apa', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Abu' }); const base = (await db.counts());
    await assert.rejects(db.payments.recordPayment(s.id, '2026-13'), 'VALIDATION'); await assert.rejects(db.payments.recordPayment(s.id, M, { amountSen: 0 }), 'VALIDATION');
    await assert.rejects(db.payments.recordPayment(s.id, M, { amountSen: -5 }), 'VALIDATION'); await assert.rejects(db.payments.recordPayment(s.id, M, { paidAt: '2026-11-15 17:30' }), 'VALIDATION');
    await assert.rejects(db.payments.recordPayment('00000000-0000-4000-8000-000000000000', M), 'NOT_FOUND');
    const after = await db.counts(); assert.eq(after.payments, 0); assert.eq(after.sync_outbox, base.sync_outbox);
  });
}, IDB);

test('Pembatalan: sebab wajib, rekod negatif merujuk asal, resit asal kekal, idempoten', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Abu' }); const p = (await db.payments.recordPayment(s.id, M)).payment;
    await assert.rejects(db.payments.voidPayment(p.id, ''), 'VALIDATION'); await assert.rejects(db.payments.voidPayment(p.id, 'ab'), 'VALIDATION'); assert.eq((await db.counts()).payments, 1);
    const v = await db.payments.voidPayment(p.id, 'Salah rekod'); assert.deepEq([v.created, v.void.type, v.void.amount_sen, v.void.void_of, v.void.void_reason], [true, 'batal', -10000, p.id, 'Salah rekod']);
    assert.ok(/^RB202611-1-/.test(v.void.receipt_no)); assert.eq(v.void.id, det.voidOf(p.id));
    const st = await db.payments.statusFor(s.id, M); assert.deepEq([st.paid, st.net_sen, st.history.map((h) => h.type)], [false, 0, ['bayar', 'batal']]);
    const again = await db.payments.voidPayment(p.id, 'Sebab lain'); assert.eq(again.created, false); assert.eq((await db.counts()).payments, 2);
    assert.eq((await db.payments.listByStudent(s.id)).find((x) => x.id === p.id).amount_sen, 10000, 'bayaran asal tidak diubah');
    await assert.rejects(db.payments.voidPayment(v.void.id, 'batal pembatalan'), 'NOT_A_PAYMENT'); await assert.rejects(db.payments.voidPayment('00000000-0000-4000-8000-000000000000', 'sebab'), 'NOT_FOUND');
  });
}, IDB);

test('Bayar semula selepas batal = urutan (seq) 2; sejarah penuh dikekalkan', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Abu' }); const p1 = (await db.payments.recordPayment(s.id, M)).payment; await db.payments.voidPayment(p1.id, 'Silap');
    const p2 = await db.payments.recordPayment(s.id, M); assert.deepEq([p2.created, p2.payment.seq], [true, 2]); assert.ok(p2.payment.id !== p1.id); assert.ok(p2.payment.receipt_no !== p1.receipt_no);
    const st = await db.payments.statusFor(s.id, M); assert.deepEq([st.paid, st.net_sen, st.history.length, st.active.id === p2.payment.id], [true, 10000, 3, true]);
    assert.eq((await db.payments.listByMonth(M)).length, 3);
  });
}, IDB);

test('Lejar tidak boleh diubah; satu pembatalan sahaja bagi satu bayaran (indeks unik void_of)', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Abu' }); const p = (await db.payments.recordPayment(s.id, M)).payment; const v = (await db.payments.voidPayment(p.id, 'Silap')).void;
    assert.throws(() => db.payments.softDelete(p.id), 'LEDGER_IMMUTABLE'); assert.throws(() => db.payments.restore(p.id), 'LEDGER_IMMUTABLE');
    const dup = { ...v, id: '11111111-1111-4111-8111-111111111111', receipt_no: 'RB-LAIN-1', seq: 9 };
    await assert.rejects(db.run(['payments'], 'readwrite', (t) => t.add('payments', dup)), 'UNIQUE_VIOLATION');
    const dupReceipt = { ...p, id: '22222222-2222-4222-8222-222222222222', seq: 7, void_of: null };
    await assert.rejects(db.run(['payments'], 'readwrite', (t) => t.add('payments', dupReceipt)), 'UNIQUE_VIOLATION', 'no. resit unik');
  });
}, IDB);

test('Dua peranti OFFLINE: bayaran bulan sama tidak berganda selepas segerak', async () => {
  await withDbs(async (A, B) => {
    const s = await A.students.create({ name: 'Abu' }); await copyRows(A, B, 'students');
    const pa = (await A.payments.recordPayment(s.id, M, { paidAt: '2026-11-15T09:30:00Z' })).payment; const pb = (await B.payments.recordPayment(s.id, M, { paidAt: '2026-11-15T09:31:00Z' })).payment;
    assert.deepEq([pa.id === pb.id, pa.receipt_no === pb.receipt_no, pa.seq === pb.seq], [true, true, true]);
    await copyRows(A, B, 'payments'); await copyRows(B, A, 'payments');
    for (const D of [A, B]) { assert.eq((await rawAll(D, 'payments')).length, 1); const st = await D.payments.statusFor(s.id, M); assert.deepEq([st.paid, st.net_sen], [true, 10000]); }
  });
}, IDB);

test('Dua peranti OFFLINE: A bayar-batal-bayar semula, B bayar; selepas gabungan tiada pendua dan jumlah bersih RM100', async () => {
  await withDbs(async (A, B) => {
    const s = await A.students.create({ name: 'Abu' }); await copyRows(A, B, 'students');
    const p1 = (await A.payments.recordPayment(s.id, M)).payment; await A.payments.voidPayment(p1.id, 'Silap'); await A.payments.recordPayment(s.id, M);
    await B.payments.recordPayment(s.id, M);
    await copyRows(A, B, 'payments'); await copyRows(B, A, 'payments');
    for (const D of [A, B]) { const rows = await rawAll(D, 'payments'); assert.eq(rows.length, 3, 'pay1 + void1 + pay2'); assert.eq(new Set(rows.map((r) => r.id)).size, 3); const st = await D.payments.statusFor(s.id, M); assert.deepEq([st.paid, st.net_sen, st.active.seq], [true, 10000, 2]); }
  });
}, IDB);

test('Dua peranti OFFLINE: kedua-duanya batalkan bayaran sama = satu rekod pembatalan', async () => {
  await withDbs(async (A, B) => {
    const s = await A.students.create({ name: 'Abu' }); await copyRows(A, B, 'students'); const p = (await A.payments.recordPayment(s.id, M)).payment; await copyRows(A, B, 'payments');
    const va = (await A.payments.voidPayment(p.id, 'Sebab A')).void; const vb = (await B.payments.voidPayment(p.id, 'Sebab B')).void; assert.eq(va.id, vb.id);
    await copyRows(A, B, 'payments'); await copyRows(B, A, 'payments'); assert.eq((await rawAll(A, 'payments')).length, 2); assert.eq((await A.payments.statusFor(s.id, M)).net_sen, 0);
  });
}, IDB);
