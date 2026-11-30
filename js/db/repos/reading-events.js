import { EntityRepo } from './base.js';
import { newId } from '../../core/ids.js';
import { ConflictError } from '../../core/errors.js';
import { localDateOf, toUtcIso } from '../../core/time-kl.js';

// Peristiwa bacaan TAMBAH-SAHAJA, tanpa had automatik (V4 menghad 15). Kemajuan = terbitan.
export class ReadingEventsRepo extends EntityRepo {
  constructor(app) { super(app, 'reading_events'); }
  async append(studentId, { surah, ayah, recordType = 'tahsin', note = '', recordedAt, source = 'app', id } = {}) {
    const at = toUtcIso(recordedAt === undefined ? this.app.nowIso() : recordedAt);
    const row = this.stamp({ id: id || newId(), student_id: studentId, surah, ayah, record_type: recordType, note: String(note ?? ''), recorded_at: at, local_date: localDateOf(at), source }, null);
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      if (id && (await t.get(this.store, id))) throw new ConflictError('DUPLICATE_ID', 'Peristiwa dengan ID ini sudah wujud.', { id });
      return this.save(t, row, null);
    });
  }
  async listByStudent(studentId, { limit = 0, descending = false } = {}) {
    const rows = await this.app.run([this.store], 'readonly', (t) => t.getAllByIndex(this.store, 'student_id', studentId));
    rows.sort((a, b) => (a.recorded_at < b.recorded_at ? -1 : a.recorded_at > b.recorded_at ? 1 : a.id < b.id ? -1 : 1));
    if (descending) rows.reverse();
    return limit ? rows.slice(0, limit) : rows;
  }
  async latest(studentId) { return (await this.listByStudent(studentId, { limit: 1, descending: true }))[0] || null; }
  async progress(studentId) {
    const out = {};
    for (const e of await this.listByStudent(studentId)) out[e.surah] = Math.max(out[e.surah] || 0, e.ayah);
    return out;
  }
  async countByStudent(studentId) { return this.app.run([this.store], 'readonly', (t) => t.count(this.store, 'student_id', studentId)); }
  // Peristiwa tidak boleh diedit atau dipadam melalui repositori ini.
  softDelete() { throw new ConflictError('EVENTS_APPEND_ONLY', 'Sejarah bacaan tidak boleh dipadam.'); }
  restore() { throw new ConflictError('EVENTS_APPEND_ONLY', 'Sejarah bacaan tidak boleh diubah.'); }
}
