import { EntityRepo } from './base.js';
import { newId } from '../../core/ids.js';
import { normalizePhoneMY } from '../../core/phone.js';

const byOrder = (a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1);

export class StudentsRepo extends EntityRepo {
  constructor(app) { super(app, 'students'); }
  async create({ name, phone = null }) {
    const row = this.stamp({ id: newId(), name: String(name ?? '').trim(), phone: normalizePhoneMY(phone), archived_at: null, archive_reason: null }, null);
    return this.app.run(this.stores(), 'readwrite', (t) => this.save(t, row, null));
  }
  async update(id, patch, { expectedRev } = {}) {
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      const ex = await this.mustGet(t, id, 'Pelajar');
      this.checkRev(ex, expectedRev);
      const next = { ...ex };
      if ('name' in patch) next.name = String(patch.name ?? '').trim();
      if ('phone' in patch) next.phone = normalizePhoneMY(patch.phone);
      return this.save(t, this.stamp(next, ex), ex);
    });
  }
  async archive(id, reason = null) {
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      const ex = await this.mustGet(t, id, 'Pelajar');
      if (ex.archived_at) return ex;
      return this.save(t, this.stamp({ ...ex, archived_at: this.app.nowIso(), archive_reason: reason }, ex), ex);
    });
  }
  async unarchive(id) {
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      const ex = await this.mustGet(t, id, 'Pelajar');
      if (!ex.archived_at) return ex;
      return this.save(t, this.stamp({ ...ex, archived_at: null, archive_reason: null }, ex), ex);
    });
  }
  remove(id) { return this.softDelete(id, 'Pelajar'); }
  // Susunan = siapa daftar dahulu (created_at, kemudian id).
  async list({ archived = 'exclude' } = {}) {
    const all = await this.listAll();
    return all.filter((s) => archived === 'all' || (archived === 'only' ? !!s.archived_at : !s.archived_at)).sort(byOrder);
  }
}
