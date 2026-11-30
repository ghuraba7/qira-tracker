import { EntityRepo } from './base.js';
import { det } from '../../core/ids.js';

export class DailyNotesRepo extends EntityRepo {
  constructor(app) { super(app, 'daily_notes'); }
  // Satu nota sehari seorang pelajar; teks kosong = padam (tombstone). Tiada had bilangan nota.
  async upsert(studentId, localDate, text) {
    const id = det.note(studentId, localDate);
    const body = String(text ?? '').trim();
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      const ex = await t.get(this.store, id);
      if (!body) {
        if (!ex || ex.deleted_at) return null;
        await this.save(t, this.stamp({ ...ex, deleted_at: this.app.nowIso() }, ex), ex, 'delete');
        return null;
      }
      if (ex && !ex.deleted_at && ex.text === body) return ex;
      return this.save(t, this.stamp({ id, student_id: studentId, local_date: localDate, text: body, deleted_at: null }, ex || null), ex || null);
    });
  }
  get(studentId, localDate) { return this.getById(det.note(studentId, localDate)); }
  async listByStudent(studentId) {
    const rows = await this.app.run([this.store], 'readonly', (t) => t.getAllByIndex(this.store, 'student_id', studentId));
    return rows.filter((r) => !r.deleted_at).sort((a, b) => (a.local_date < b.local_date ? -1 : 1));
  }
}
