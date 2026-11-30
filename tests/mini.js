// Pengujian mini tanpa kebergantungan; berjalan sama di Node dan pelayar.
export const registry = [];
export function test(name, fn, opts = {}) { registry.push({ name, fn, opts }); }

export class AssertionError extends Error {}
const fmt = (v) => { try { return typeof v === 'string' ? JSON.stringify(v) : JSON.stringify(v) ?? String(v); } catch { return String(v); } };
function matches(e, pred) {
  if (pred === undefined) return true;
  if (typeof pred === 'string') return e && e.code === pred;
  if (typeof pred === 'function' && pred.prototype instanceof Error) return e instanceof pred;
  if (typeof pred === 'function') return pred(e) === true;
  return false;
}
export const assert = {
  ok(v, msg = 'ok') { if (!v) throw new AssertionError(`${msg} (nilai: ${fmt(v)})`); },
  eq(a, b, msg = 'eq') { if (!Object.is(a, b)) throw new AssertionError(`${msg}: jangkaan ${fmt(b)}, dapat ${fmt(a)}`); },
  deepEq(a, b, msg = 'deepEq') { const x = fmt(a), y = fmt(b); if (x !== y) throw new AssertionError(`${msg}: jangkaan ${y}, dapat ${x}`); },
  throws(fn, pred, msg = 'throws') {
    let err; try { fn(); } catch (e) { err = e; }
    if (!err) throw new AssertionError(`${msg}: tiada ralat dilempar`);
    if (!matches(err, pred)) throw new AssertionError(`${msg}: ralat tidak sepadan (${err.name}/${err.code}: ${err.message})`);
  },
  async rejects(p, pred, msg = 'rejects') {
    let err; try { await (typeof p === 'function' ? p() : p); } catch (e) { err = e; }
    if (!err) throw new AssertionError(`${msg}: tiada ralat`);
    if (!matches(err, pred)) throw new AssertionError(`${msg}: ralat tidak sepadan (${err.name}/${err.code}: ${err.message})`);
    return err;
  },
};

export async function runAll({ onResult = () => {}, env = globalThis } = {}) {
  const results = [];
  for (const t of registry) {
    const r = { name: t.name, status: 'pass', ms: 0, error: null };
    const needs = [].concat(t.opts.needs || []);
    const missing = needs.filter((n) => (n === 'indexedDB' ? !env.indexedDB : n === 'node' ? typeof process === 'undefined' || !process.versions?.node : n === 'browser' ? typeof document === 'undefined' : false));
    if (missing.length) { r.status = 'skip'; r.error = `perlu: ${missing.join(', ')}`; }
    else {
      const t0 = Date.now();
      try { await t.fn(); } catch (e) { r.status = 'fail'; r.error = `${e.name}: ${e.message}`; }
      r.ms = Date.now() - t0;
    }
    results.push(r); onResult(r);
  }
  return results;
}
