import { test, assert } from '../mini.js';
import { withDb } from '../helpers.js';
import { createAppDb } from '../../js/db/index.js';
import { STORES, SYNCED_STORES } from '../../js/db/schema.js';
import { newId } from '../../js/core/ids.js';
import { StorageError, ConflictError, ValidationError } from '../../js/core/errors.js';
const IDB = { needs: 'indexedDB' };
const drop = (n) => new Promise((r) => { const q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = () => r(); });

test('IDB: semua store dan indeks dicipta tepat mengikut skema', async () => {
  await withDb(async (db) => {
    await db.run(STORES.map((s) => s.name), 'readonly', async (t) => {
      for (const def of STORES) {
        const st = t.tx.objectStore(def.name);
        assert.eq(JSON.stringify(st.keyPath), JSON.stringify(def.keyPath), `${def.name} keyPath`); assert.eq(st.autoIncrement, !!def.autoIncrement, `${def.name} autoIncrement`);
        assert.eq(st.indexNames.length, def.indexes.length, `${def.name} bilangan indeks`);
        for (const ix of def.indexes) { const i = st.index(ix.name); assert.eq(i.unique, !!ix.unique, `${def.name}.${ix.name} unik`); assert.eq(JSON.stringify(i.keyPath), JSON.stringify(ix.keyPath), `${def.name}.${ix.name} keyPath`); }
      }
    });
    assert.eq(await db.schemaVersion(), 1); assert.ok(SYNCED_STORES.includes('payments') && !SYNCED_STORES.includes('app_log'));
  });
}, IDB);

test('IDB: ralat dalam transaksi membatalkan SEMUA tulisan (atomik)', async () => {
  await withDb(async (db) => {
    await assert.rejects(db.run(['holidays'], 'readwrite', async (t) => { await t.put('holidays', { id: newId(), local_date: '2026-11-01' }); throw new Error('sengaja'); }));
    assert.eq((await db.counts()).holidays, 0);
  });
}, IDB);

test('IDB: kegagalan pengesahan tidak meninggalkan rekod separuh siap atau baris outbox', async () => {
  await withDb(async (db) => {
    const s = await db.students.create({ name: 'Abu' }); const before = await db.counts();
    await assert.rejects(db.registrations.set(s.id, '2026-11', [{ weekday: 1, start: '20:00', end: '20:30' }, { weekday: 1, start: '20:00', end: '21:00' }]), 'VALIDATION');
    const after = await db.counts(); assert.eq(after.registrations, 0); assert.eq(after.sync_outbox, before.sync_outbox);
  });
}, IDB);

test('IDB: pelanggaran kunci unik dipetakan ConflictError(UNIQUE_VIOLATION)', async () => {
  await withDb(async (db) => {
    await db.run(['holidays'], 'readwrite', (t) => t.add('holidays', { id: newId(), local_date: '2026-11-01' }));
    const e = await assert.rejects(db.run(['holidays'], 'readwrite', (t) => t.add('holidays', { id: newId(), local_date: '2026-11-01' })), 'UNIQUE_VIOLATION');
    assert.ok(e instanceof ConflictError);
  });
}, IDB);

test('IDB: tulis dalam transaksi readonly dipetakan StorageError', async () => {
  await withDb(async (db) => { const e = await assert.rejects(db.run(['meta'], 'readonly', (t) => t.put('meta', { key: 'x', value: 1 }))); assert.ok(e instanceof StorageError); });
}, IDB);

test('IDB: data dan deviceId kekal selepas tutup dan buka semula', async () => {
  const name = `t-${newId()}`; let id1, sid;
  try {
    const a = await createAppDb({ name }); id1 = a.deviceId; sid = (await a.students.create({ name: 'Abu' })).id; a.close();
    const b = await createAppDb({ name }); assert.eq(b.deviceId, id1); assert.eq((await b.students.getById(sid)).name, 'Abu'); assert.eq(await b.schemaVersion(), 1); b.close();
  } finally { await drop(name); }
}, IDB);

test('IDB: run() membuka semula sambungan yang ditutup secara automatik', async () => {
  await withDb(async (db) => { await db.students.create({ name: 'Abu' }); db.database.close(); assert.eq((await db.students.list()).length, 1); });
}, IDB);

test('IDB: pangkalan data versi lebih baharu ditolak dengan VERSION_ERROR', async () => {
  const name = `t-${newId()}`;
  try {
    await new Promise((res, rej) => { const q = indexedDB.open(name, 5); q.onsuccess = () => { q.result.close(); res(); }; q.onerror = () => rej(q.error); });
    await assert.rejects(createAppDb({ name }), 'VERSION_ERROR');
  } finally { await drop(name); }
}, IDB);

test('IDB: persekitaran tanpa IndexedDB memberi ralat NO_IDB yang jelas', async () => {
  const e = await assert.rejects(createAppDb({ name: 'x', factory: null }), 'NO_IDB'); assert.ok(/IndexedDB/.test(e.message));
});

test('IDB: 1,000 baris dalam satu transaksi (prestasi dan ketepatan)', async () => {
  await withDb(async (db) => {
    const t0 = Date.now();
    await db.run(['app_log'], 'readwrite', async (t) => { for (let i = 0; i < 1000; i++) await t.add('app_log', { i }); });
    assert.eq((await db.counts()).app_log, 1000); assert.ok(Date.now() - t0 < 5000, `lambat: ${Date.now() - t0} ms`);
  });
}, IDB);
