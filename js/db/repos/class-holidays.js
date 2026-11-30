import { EntityRepo } from './base.js';
import { det } from '../../core/ids.js';

// Cuti KELAS pilihan pengguna (cth. tiada kelas). Cuti awam/sekolah Malaysia datang daripada data/holidays-my.json.
export class ClassHolidaysRepo extends EntityRepo {
  constructor(app) { super(app, 'holidays'); }
  async add(localDate, name = 'Cuti') {
    const id = det.holiday(localDate);
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      const ex = await t.get(this.store, id);
      if (ex && !ex.deleted_at && ex.name === String(name).trim()) return ex;
      return this.save(t, this.stamp({ id, local_date: localDate, name: String(name).trim(), scope: 'class', deleted_at: null }, ex || null), ex || null);
    });
  }
  async remove(localDate) {
    const id = det.holiday(localDate);
    const ex = await this.getById(id);
    return ex ? this.softDelete(id, 'Cuti kelas') : null;
  }
  get(localDate) { return this.getById(det.holiday(localDate)); }
  async list({ from = '0000-00-00', to = '9999-99-99' } = {}) {
    return (await this.listAll()).filter((h) => h.local_date >= from && h.local_date <= to).sort((a, b) => (a.local_date < b.local_date ? -1 : 1));
  }
}
