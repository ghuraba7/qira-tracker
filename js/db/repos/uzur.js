import { EntityRepo } from './base.js';
import { det, newId } from '../../core/ids.js';
import { NotFoundError } from '../../core/errors.js';

export class UzurTopicsRepo extends EntityRepo {
  constructor(app) { super(app, 'uzur_topics'); }
  async add({ title, kind }) {
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      const all = (await t.getAll(this.store)).filter((r) => !r.deleted_at);
      const sort = all.reduce((m, r) => Math.max(m, r.sort), 0) + 1;
      return this.save(t, this.stamp({ id: newId(), title: String(title ?? '').trim(), kind, sort }, null), null);
    });
  }
  async update(id, patch) {
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      const ex = await this.mustGet(t, id, 'Topik');
      const next = { ...ex };
      if ('title' in patch) next.title = String(patch.title ?? '').trim();
      if ('kind' in patch) next.kind = patch.kind;
      return this.save(t, this.stamp(next, ex), ex);
    });
  }
  remove(id) { return this.softDelete(id, 'Topik'); }
  async list() { return (await this.listAll()).sort((a, b) => a.sort - b.sort || (a.id < b.id ? -1 : 1)); }
}

export class UzurProgressRepo extends EntityRepo {
  constructor(app) { super(app, 'uzur_progress'); }
  // Tanda/batal tanda "dah diajar". Mengembalikan true jika kini ditandakan.
  async toggle(studentId, topicId, localDate) {
    const id = det.uzurProgress(studentId, topicId);
    return this.app.run(this.stores('students', 'uzur_topics'), 'readwrite', async (t) => {
      const st = await t.get('students', studentId); const tp = await t.get('uzur_topics', topicId);
      if (!st || st.deleted_at) throw new NotFoundError('Pelajar', studentId);
      if (!tp || tp.deleted_at) throw new NotFoundError('Topik', topicId);
      const ex = await t.get(this.store, id);
      if (ex && !ex.deleted_at) { await this.save(t, this.stamp({ ...ex, deleted_at: this.app.nowIso() }, ex), ex, 'delete'); return false; }
      await this.save(t, this.stamp({ id, student_id: studentId, topic_id: topicId, done_local_date: localDate, deleted_at: null }, ex || null), ex || null);
      return true;
    });
  }
  async listByStudent(studentId) { return (await this.app.run([this.store], 'readonly', (t) => t.getAllByIndex(this.store, 'student_id', studentId))).filter((r) => !r.deleted_at); }
}
