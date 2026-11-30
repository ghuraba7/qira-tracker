// Asas repositori: setiap tulisan = rekod + baris outbox dalam SATU transaksi (atom).
import { validateRow } from '../../core/validate.js';
import { newId } from '../../core/ids.js';
import { ConflictError, NotFoundError } from '../../core/errors.js';

export class EntityRepo {
  constructor(app, store, { synced = true } = {}) { this.app = app; this.store = store; this.synced = synced; }
  stores(...extra) { return [...new Set([this.store, ...(this.synced ? ['sync_outbox'] : []), ...extra])]; }
  stamp(row, existing) {
    const now = this.app.nowIso();
    row.rev = existing ? existing.rev + 1 : 1;
    row.created_at = existing ? existing.created_at : now;
    row.updated_at = now;
    row.updated_by_device = this.app.deviceId;
    if (row.deleted_at === undefined) row.deleted_at = null;
    return row;
  }
  async save(t, row, existing, op = 'upsert') {
    validateRow(this.store, row);
    await t.put(this.store, row);
    if (this.synced) {
      await t.add('sync_outbox', {
        op_id: newId(), entity: this.store, entity_id: row.id ?? row.key, op,
        base_rev: existing ? existing.rev : 0, rev: row.rev, payload: row,
        client_ts: row.updated_at, device_id: this.app.deviceId, status: 'pending', attempts: 0,
      });
    }
    return row;
  }
  checkRev(existing, expectedRev) {
    if (expectedRev !== undefined && existing.rev !== expectedRev) {
      throw new ConflictError('REV_MISMATCH', 'Rekod telah diubah di tempat lain. Muat semula dan cuba lagi.', { expected: expectedRev, actual: existing.rev });
    }
  }
  async mustGet(t, id, what, { includeDeleted = false } = {}) {
    const r = await t.get(this.store, id);
    if (!r || (!includeDeleted && r.deleted_at)) throw new NotFoundError(what, id);
    return r;
  }
  async getById(id, { includeDeleted = false } = {}) {
    return this.app.run([this.store], 'readonly', async (t) => {
      const r = await t.get(this.store, id);
      return r && (includeDeleted || !r.deleted_at) ? r : null;
    });
  }
  async listAll({ includeDeleted = false } = {}) {
    return this.app.run([this.store], 'readonly', async (t) => (await t.getAll(this.store)).filter((r) => includeDeleted || !r.deleted_at));
  }
  async softDelete(id, what = 'Rekod') {
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      const ex = await this.mustGet(t, id, what);
      return this.save(t, this.stamp({ ...ex, deleted_at: this.app.nowIso() }, ex), ex, 'delete');
    });
  }
  async restore(id, what = 'Rekod') {
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      const ex = await this.mustGet(t, id, what, { includeDeleted: true });
      if (!ex.deleted_at) return ex;
      return this.save(t, this.stamp({ ...ex, deleted_at: null }, ex), ex, 'upsert');
    });
  }
}
