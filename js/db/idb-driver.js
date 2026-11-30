// Pemacu IndexedDB nipis. Peraturan penting: di dalam fn transaksi, HANYA await janji IndexedDB
// (get/put/add/...). Jangan await fetch, crypto.subtle atau setTimeout - transaksi akan tamat awal.
import { StorageError, mapStorageError } from '../core/errors.js';

const reqP = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

export class Tx {
  constructor(tx) { this.tx = tx; }
  s(name) { return this.tx.objectStore(name); }
  get(store, key) { return reqP(this.s(store).get(key)); }
  getByIndex(store, index, key) { return reqP(this.s(store).index(index).get(key)); }
  getAll(store) { return reqP(this.s(store).getAll()); }
  getAllByIndex(store, index, query) { return reqP(this.s(store).index(index).getAll(query)); }
  count(store, index, query) { const o = index ? this.s(store).index(index) : this.s(store); return reqP(o.count(query)); }
  put(store, value) { return reqP(this.s(store).put(value)); }
  add(store, value) { return reqP(this.s(store).add(value)); }
  delete(store, key) { return reqP(this.s(store).delete(key)); }
  clear(store) { return reqP(this.s(store).clear()); }
}

function ensureStores(idb, tx, stores) {
  for (const def of stores) {
    const st = idb.objectStoreNames.contains(def.name) ? tx.objectStore(def.name)
      : idb.createObjectStore(def.name, { keyPath: def.keyPath, autoIncrement: !!def.autoIncrement });
    for (const ix of def.indexes || []) {
      if (!st.indexNames.contains(ix.name)) st.createIndex(ix.name, ix.keyPath, { unique: !!ix.unique });
    }
  }
}

export class Database {
  constructor(opts) { this.opts = opts; this.idb = null; this.closed = true; }
  async open() {
    const { name, version, stores, factory, blockedMs = 10000 } = this.opts;
    if (!factory) throw new StorageError('NO_IDB', 'IndexedDB tidak tersedia pada pelayar ini.');
    this.idb = await new Promise((resolve, reject) => {
      let req;
      try { req = factory.open(name, version); } catch (e) { reject(mapStorageError(e)); return; }
      let blockedTimer = null;
      req.onupgradeneeded = (ev) => { ensureStores(req.result, req.transaction, stores); if (this.opts.onUpgrade) this.opts.onUpgrade(ev.oldVersion, req.result, req.transaction); };
      req.onblocked = () => { blockedTimer = setTimeout(() => reject(new StorageError('BLOCKED', 'Tutup tab lain aplikasi ini untuk menyiapkan kemas kini pangkalan data.')), blockedMs); };
      req.onsuccess = () => { clearTimeout(blockedTimer); resolve(req.result); };
      req.onerror = () => { clearTimeout(blockedTimer); reject(mapStorageError(req.error)); };
    });
    this.idb.onversionchange = () => { this.idb.close(); this.closed = true; };
    this.idb.onclose = () => { this.closed = true; };
    this.closed = false;
    return this;
  }
  close() { if (this.idb) this.idb.close(); this.closed = true; }
  async run(storeNames, mode, fn) {
    if (this.closed) await this.open(); // pulih sekali jika sambungan ditutup (contoh versionchange)
    let tx;
    try { tx = this.idb.transaction(storeNames, mode); } catch (e) { throw mapStorageError(e); }
    const done = new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onabort = () => rej(tx.error || new DOMException('Transaksi dibatalkan', 'AbortError'));
    });
    done.catch(() => {}); // elak amaran unhandled rejection; kita await semula di bawah
    let result; let fnErr = null;
    try { result = await fn(new Tx(tx)); } catch (e) { fnErr = e; try { tx.abort(); } catch { /* sudah tamat */ } }
    try { await done; } catch (e) { throw mapStorageError(fnErr || e); }
    if (fnErr) throw mapStorageError(fnErr);
    return result;
  }
}
export async function openDatabase(opts) { return new Database(opts).open(); }
