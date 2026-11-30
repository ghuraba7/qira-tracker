import { EntityRepo } from './base.js';
import { det } from '../../core/ids.js';
import { ConflictError } from '../../core/errors.js';
import { monthOf, weekdayOf } from '../../core/time-kl.js';

// Kelas ganti: sesi asal yang tak hadir -> dijadualkan semula. ID deterministik (pelajar+tarikh asal+sesi).
export class MakeupsRepo extends EntityRepo {
  constructor(app) { super(app, 'makeups'); }
  async create(studentId, originalDate, originalSessionUid) {
    const id = det.makeup(studentId, originalDate, originalSessionUid);
    return this.app.run(this.stores('registrations'), 'readwrite', async (t) => {
      const reg = await t.get('registrations', det.registration(studentId, monthOf(originalDate)));
      const ok = reg && !reg.deleted_at && reg.sessions.some((s) => s.session_uid === originalSessionUid && s.weekday === weekdayOf(originalDate));
      if (!ok) throw new ConflictError('SESSION_NOT_REGISTERED', 'Sesi asal tidak berdaftar pada tarikh itu.', { studentId, originalDate });
      const ex = await t.get(this.store, id);
      if (ex && !ex.deleted_at && ex.status !== 'cancelled') return ex;
      const row = this.stamp({ id, student_id: studentId, original_date: originalDate, original_session_uid: originalSessionUid, status: 'pending', scheduled_date: null, start: null, end: null, attendance_id: null, deleted_at: null }, ex || null);
      return this.save(t, row, ex || null);
    });
  }
  async _set(id, mut) {
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      const ex = await this.mustGet(t, id, 'Kelas ganti');
      return this.save(t, this.stamp(mut({ ...ex }), ex), ex);
    });
  }
  schedule(id, { date, start, end }) { return this._set(id, (r) => Object.assign(r, { status: 'scheduled', scheduled_date: date, start, end })); }
  unschedule(id) { return this._set(id, (r) => Object.assign(r, { status: 'pending', scheduled_date: null, start: null, end: null })); }
  complete(id, attendanceId = null) { return this._set(id, (r) => Object.assign(r, { status: 'done', attendance_id: attendanceId })); }
  cancel(id) { return this._set(id, (r) => Object.assign(r, { status: 'cancelled' })); }
  async listPending() { return (await this.app.run([this.store], 'readonly', (t) => t.getAllByIndex(this.store, 'status', 'pending'))).filter((r) => !r.deleted_at); }
  async listByStudent(studentId) { return (await this.app.run([this.store], 'readonly', (t) => t.getAllByIndex(this.store, 'student_id', studentId))).filter((r) => !r.deleted_at); }
}
