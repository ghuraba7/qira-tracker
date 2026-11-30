import { EntityRepo } from './base.js';

export class SettingsRepo extends EntityRepo {
  constructor(app) { super(app, 'settings'); }
  async get(key, fallback = undefined) {
    const r = await this.app.run([this.store], 'readonly', (t) => t.get(this.store, key));
    return r && !r.deleted_at ? r.value : fallback;
  }
  async set(key, value) {
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      const ex = await t.get(this.store, key);
      const now = this.app.nowIso();
      const row = { key, value, rev: ex ? ex.rev + 1 : 1, updated_at: now, updated_by_device: this.app.deviceId, deleted_at: null };
      return this.save(t, row, ex || null);
    });
  }
  async remove(key) {
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      const ex = await t.get(this.store, key);
      if (!ex || ex.deleted_at) return false;
      await this.save(t, { ...ex, rev: ex.rev + 1, updated_at: this.app.nowIso(), updated_by_device: this.app.deviceId, deleted_at: this.app.nowIso() }, ex, 'delete');
      return true;
    });
  }
}
