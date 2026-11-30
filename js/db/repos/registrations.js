import { EntityRepo } from './base.js';
import { det, newId } from '../../core/ids.js';
import { NotFoundError, ValidationError } from '../../core/errors.js';
import { isValidMonth, isValidDate, monthOf, weekdayOf } from '../../core/time-kl.js';

export class RegistrationsRepo extends EntityRepo {
  constructor(app) { super(app, 'registrations'); }

  // sessions: [{weekday 0-6, start 'HH:MM', end 'HH:MM', session_uid?}]. session_uid dikekalkan jika sesi sama (hari+mula).
  async set(studentId, month, sessions) {
    if (!isValidMonth(month)) throw new ValidationError([{ field: 'month', msg: 'Bulan mesti YYYY-MM' }]);
    const id = det.registration(studentId, month);
    return this.app.run(this.stores('students'), 'readwrite', async (t) => {
      const st = await t.get('students', studentId);
      if (!st || st.deleted_at) throw new NotFoundError('Pelajar', studentId);
      const ex = await t.get(this.store, id);
      const prev = new Map((ex?.sessions || []).map((s) => [`${s.weekday}|${s.start}`, s.session_uid]));
      const list = (Array.isArray(sessions) ? sessions : []).map((s) => ({
        session_uid: s.session_uid || prev.get(`${s.weekday}|${s.start}`) || newId(), weekday: s.weekday, start: s.start, end: s.end,
      }));
      const row = this.stamp({ id, student_id: studentId, month, sessions: list, deleted_at: null }, ex || null);
      return this.save(t, row, ex || null);
    });
  }
  async get(studentId, month) { return this.getById(det.registration(studentId, month)); }
  async listByMonth(month) {
    return this.app.run([this.store], 'readonly', async (t) => (await t.getAllByIndex(this.store, 'month', month)).filter((r) => !r.deleted_at));
  }
  async remove(studentId, month) { return this.softDelete(det.registration(studentId, month), 'Pendaftaran'); }
  // Salin pendaftaran bulan lepas (sesi mendapat session_uid BARU kerana kehadiran terikat pada bulan).
  async copyMonth(fromMonth, toMonth, { studentIds = null } = {}) {
    const src = await this.listByMonth(fromMonth);
    let n = 0;
    for (const r of src) {
      if (studentIds && !studentIds.includes(r.student_id)) continue;
      if (await this.get(r.student_id, toMonth)) continue;
      await this.set(r.student_id, toMonth, r.sessions.map(({ weekday, start, end }) => ({ weekday, start, end })));
      n++;
    }
    return n;
  }
  // Sesi pelajar pada tarikh tertentu (ikut hari dalam minggu, KL).
  async sessionsOn(studentId, localDate) {
    if (!isValidDate(localDate)) throw new ValidationError([{ field: 'local_date', msg: 'Tarikh tidak sah' }]);
    const reg = await this.get(studentId, monthOf(localDate));
    return reg ? reg.sessions.filter((s) => s.weekday === weekdayOf(localDate)) : [];
  }
}
