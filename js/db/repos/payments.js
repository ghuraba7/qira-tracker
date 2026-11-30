import { EntityRepo } from './base.js';
import { det, receiptNo } from '../../core/ids.js';
import { ConflictError, NotFoundError, ValidationError } from '../../core/errors.js';
import { isValidMonth, localDateOf, timeKL, toUtcIso } from '../../core/time-kl.js';
import { MONTHLY_FEE_SEN } from '../../core/constants.js';

// Lejar transaksi tambah-sahaja. 'bayar' = bayaran; 'batal' = pembatalan (rekod baharu, jumlah negatif, rujuk bayaran asal).
// ID bayaran dan pembatalan DETERMINISTIK (pelajar+bulan+seq / bayaran asal) => dua peranti offline yang
// membuat tindakan sama menghasilkan rekod yang sama, bukan dua rekod.
const bySeq = (a, b) => a.seq - b.seq;

export class PaymentsRepo extends EntityRepo {
  constructor(app) { super(app, 'payments'); }

  async recordPayment(studentId, month, { paidAt, amountSen = MONTHLY_FEE_SEN } = {}) {
    if (!isValidMonth(month)) throw new ValidationError([{ field: 'month', msg: 'Bulan mesti YYYY-MM' }]);
    const at = toUtcIso(paidAt === undefined ? this.app.nowIso() : paidAt);
    return this.app.run(this.stores('students'), 'readwrite', async (t) => {
      const st = await t.get('students', studentId);
      if (!st || st.deleted_at) throw new NotFoundError('Pelajar', studentId);
      const rows = await t.getAllByIndex(this.store, 'student_month', [studentId, month]);
      const bayar = rows.filter((r) => r.type === 'bayar').sort(bySeq);
      const voided = new Set(rows.filter((r) => r.type === 'batal').map((r) => r.void_of));
      const active = bayar.find((r) => !voided.has(r.id));
      if (active) return { payment: active, created: false }; // bulan ini sudah dibayar: tidak direkod dua kali
      const seq = (bayar.length ? bayar[bayar.length - 1].seq : 0) + 1;
      const id = det.payment(studentId, month, seq);
      const row = this.stamp({
        id, student_id: studentId, month, seq, type: 'bayar', amount_sen: amountSen, paid_at: at,
        paid_local_date: localDateOf(at), paid_local_time: timeKL(at), receipt_no: receiptNo(month, seq, id), void_of: null, void_reason: null,
      }, null);
      await this.save(t, row, null);
      return { payment: row, created: true };
    });
  }

  async voidPayment(paymentId, reason, { at } = {}) {
    const when = toUtcIso(at === undefined ? this.app.nowIso() : at);
    return this.app.run(this.stores(), 'readwrite', async (t) => {
      const orig = await t.get(this.store, paymentId);
      if (!orig || orig.deleted_at) throw new NotFoundError('Bayaran', paymentId);
      if (orig.type !== 'bayar') throw new ConflictError('NOT_A_PAYMENT', 'Hanya bayaran boleh dibatalkan.', { paymentId });
      const id = det.voidOf(paymentId);
      const ex = await t.get(this.store, id);
      if (ex) return { void: ex, created: false }; // sudah dibatalkan (cth. oleh peranti lain)
      const row = this.stamp({
        id, student_id: orig.student_id, month: orig.month, seq: orig.seq, type: 'batal', amount_sen: -orig.amount_sen, paid_at: when,
        paid_local_date: localDateOf(when), paid_local_time: timeKL(when), receipt_no: receiptNo(orig.month, orig.seq, id).replace(/^RY/, 'RB'),
        void_of: paymentId, void_reason: reason == null ? '' : String(reason).trim(),
      }, null);
      await this.save(t, row, null);
      return { void: row, created: true };
    });
  }

  async statusFor(studentId, month) {
    const rows = await this.app.run([this.store], 'readonly', (t) => t.getAllByIndex(this.store, 'student_month', [studentId, month]));
    const live = rows.filter((r) => !r.deleted_at);
    const voided = new Set(live.filter((r) => r.type === 'batal').map((r) => r.void_of));
    const active = live.filter((r) => r.type === 'bayar' && !voided.has(r.id)).sort(bySeq).pop() || null;
    const history = live.slice().sort((a, b) => (a.paid_at < b.paid_at ? -1 : a.paid_at > b.paid_at ? 1 : a.type === 'bayar' ? -1 : 1));
    return { paid: !!active, active, net_sen: live.reduce((n, r) => n + r.amount_sen, 0), history };
  }
  async listByMonth(month) { return this.app.run([this.store], 'readonly', async (t) => (await t.getAllByIndex(this.store, 'month', month)).filter((r) => !r.deleted_at)); }
  async listByStudent(studentId) { return this.app.run([this.store], 'readonly', async (t) => (await t.getAllByIndex(this.store, 'student_id', studentId)).filter((r) => !r.deleted_at)); }
  // Tiada kemas kini atau padam pada lejar: kaedah ini sengaja menolak.
  softDelete() { throw new ConflictError('LEDGER_IMMUTABLE', 'Lejar bayaran tidak boleh dipadam. Gunakan pembatalan.'); }
  restore() { throw new ConflictError('LEDGER_IMMUTABLE', 'Lejar bayaran tidak boleh diubah.'); }
}
