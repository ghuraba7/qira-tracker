import { EntityRepo } from './base.js';
import { det } from '../../core/ids.js';
import { ConflictError, ValidationError } from '../../core/errors.js';
import { isValidDate, monthOf, weekdayOf, toUtcIso } from '../../core/time-kl.js';

// Kehadiran dikunci pada (pelajar, tarikh, session_uid): lebih daripada satu sesi sehari = rekod berasingan.
export class AttendanceRepo extends EntityRepo {
  constructor(app) { super(app, 'attendance'); }

  async record(studentId, localDate, sessionUid, status, { tickedAt, makeupId = null } = {}) {
    if (!isValidDate(localDate)) throw new ValidationError([{ field: 'local_date', msg: 'Tarikh tidak sah' }]);
    const id = det.attendance(studentId, localDate, sessionUid);
    return this.app.run(this.stores('registrations'), 'readwrite', async (t) => {
      if (!makeupId) {
        const reg = await t.get('registrations', det.registration(studentId, monthOf(localDate)));
        const ok = reg && !reg.deleted_at && reg.sessions.some((s) => s.session_uid === sessionUid && s.weekday === weekdayOf(localDate));
        if (!ok) throw new ConflictError('SESSION_NOT_REGISTERED', 'Sesi tidak berdaftar pada tarikh ini.', { studentId, localDate });
      }
      const ex = await t.get(this.store, id);
      const ticked = status === 'hadir' ? (tickedAt ? toUtcIso(tickedAt) : this.app.nowIso()) : null;
      if (ex && !ex.deleted_at && ex.status === status && ex.makeup_id === makeupId) return { record: ex, created: false, changed: false };
      const row = this.stamp({ id, student_id: studentId, local_date: localDate, session_uid: sessionUid, status, ticked_at: ticked, makeup_id: makeupId, deleted_at: null }, ex || null);
      await this.save(t, row, ex || null);
      return { record: row, created: !ex, changed: true };
    });
  }
  tick(studentId, localDate, sessionUid, opts) { return this.record(studentId, localDate, sessionUid, 'hadir', opts); }
  markAbsent(studentId, localDate, sessionUid, opts) { return this.record(studentId, localDate, sessionUid, 'tak_hadir', opts); }
  async untick(studentId, localDate, sessionUid) {
    const id = det.attendance(studentId, localDate, sessionUid);
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      const ex = await t.get(this.store, id);
      if (!ex || ex.deleted_at) return false;
      await this.save(t, this.stamp({ ...ex, deleted_at: this.app.nowIso() }, ex), ex, 'delete');
      return true;
    });
  }
  get(studentId, localDate, sessionUid) { return this.getById(det.attendance(studentId, localDate, sessionUid)); }
  async listByDate(localDate) {
    return this.app.run([this.store], 'readonly', async (t) => (await t.getAllByIndex(this.store, 'local_date', localDate)).filter((r) => !r.deleted_at));
  }
  async listByStudent(studentId, { from = '0000-00-00', to = '9999-99-99' } = {}) {
    return this.app.run([this.store], 'readonly', async (t) => (await t.getAllByIndex(this.store, 'student_id', studentId))
      .filter((r) => !r.deleted_at && r.local_date >= from && r.local_date <= to).sort((a, b) => (a.local_date < b.local_date ? -1 : a.local_date > b.local_date ? 1 : a.session_uid < b.session_uid ? -1 : 1)));
  }
}
