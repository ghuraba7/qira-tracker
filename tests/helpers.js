import { createAppDb } from '../js/db/index.js';
import { newId } from '../js/core/ids.js';
import { setClock, resetClock } from '../js/core/time-kl.js';

const drop = (name) => new Promise((r) => { const q = indexedDB.deleteDatabase(name); q.onsuccess = q.onerror = q.onblocked = () => r(); });
// Jam palsu yang bertambah 1 saat setiap kali dibaca => cap masa deterministik dan tersusun.
export function tick(start = '2026-11-02T01:00:00.000Z', step = 1000) { let t = Date.parse(start); setClock(() => (t += step)); }
export async function withDb(fn, { clock = true } = {}) {
  const name = `t-${newId()}`; if (clock) tick();
  const db = await createAppDb({ name });
  try { return await fn(db, name); } finally { db.close(); await drop(name); resetClock(); }
}
export async function withDbs(fn) {
  const na = `t-${newId()}`, nb = `t-${newId()}`; tick();
  const a = await createAppDb({ name: na }), b = await createAppDb({ name: nb });
  try { return await fn(a, b); } finally { a.close(); b.close(); await Promise.all([drop(na), drop(nb)]); resetClock(); }
}
export const MON_WED = [{ weekday: 1, start: '20:00', end: '20:30' }, { weekday: 3, start: '20:00', end: '20:30' }];
// 2026-11-23 = Isnin, 2026-11-25 = Rabu
export async function studentWithReg(db, { name = 'Abu', month = '2026-11', sessions = MON_WED } = {}) {
  const s = await db.students.create({ name });
  const reg = await db.registrations.set(s.id, month, sessions);
  return { s, reg };
}
// Simulasi segerak tarik: salin baris mentah dari satu DB ke DB lain (put mengikut ID).
export async function copyRows(from, to, store) {
  const rows = await from.run([store], 'readonly', (t) => t.getAll(store));
  await to.run([store], 'readwrite', async (t) => { for (const r of rows) await t.put(store, r); });
  return rows.length;
}
export const rawAll = (db, store) => db.run([store], 'readonly', (t) => t.getAll(store));
