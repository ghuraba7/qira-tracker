import { createAppDb } from '../db/index.js';
import { EntityRepo } from '../db/repos/base.js';
import { ConflictError } from '../core/errors.js';
import { det, newId, receiptNo, uuidV5 } from '../core/ids.js';
import { normalizePhoneMY } from '../core/phone.js';
import { klToUtcIso, legacyV4ToUtcIso, localDateOf, timeKL, weekdayOf } from '../core/time-kl.js';
import { MONTHLY_FEE_SEN } from '../core/constants.js';

const KEY = 'qira-ui-state-v5';
const kinds = { 'Kisah Al-Quran': 'kisah_quran', Sirah: 'sirah', Ilmu: 'ilmu' };
const readingTypes = { 'Pra-Tahsin': 'pra_tahsin', Tahsin: 'tahsin', Sabaq: 'sabaq', 'Pra-Sabaq': 'pra_sabaq', Sabqi: 'sabqi', Mukhtar: 'mukhtar' };
const tables = ['students', 'registrations', 'attendance', 'payments', 'makeups', 'holidays',
  'reading_events', 'daily_notes', 'uzur_topics', 'uzur_progress', 'settings'];

function project(state, attendance) {
  const rows = Object.fromEntries(tables.map(table => [table, new Map()]));
  const add = (table, row) => rows[table].set(row.id ?? row.key, row);
  const students = new Map(state.students.map(student => [student.id, student]));
  const slot = (student, date) => {
    const month = date.slice(0, 7);
    const selected = student.reg?.[month]?.find(item => Number(item.day) === weekdayOf(date));
    return selected
      ? uuidV5(['slot', student.id, month, selected.day, selected.time].join(':'))
      : uuidV5(['adhoc', student.id, date].join(':'));
  };
  for (const student of students.values()) {
    const student_id = student.id;
    add('students', { id: student_id, name: student.name, phone: normalizePhoneMY(student.phone),
      archived_at: student.arch ? student.archivedAt ?? klToUtcIso(student.created) : null, archive_reason: null });
    for (const [month, slots] of Object.entries(student.reg ?? {})) {
      add('registrations', { id: det.registration(student_id, month), student_id, month,
        sessions: slots.map(item => ({
          session_uid: uuidV5(['slot', student_id, month, item.day, item.time].join(':')),
          weekday: Number(item.day), start: item.time, end: item.end,
        })) });
    }
    for (const [date, value] of Object.entries(student.notes ?? {})) {
      add('daily_notes', { id: det.note(student_id, date), student_id, local_date: date, text: value });
    }
  }
  for (const [month, dates] of Object.entries(attendance)) {
    for (const [date, entries] of Object.entries(dates)) {
      if (!date.startsWith(month)) continue;
      for (const [student_id, time] of Object.entries(entries)) {
        const student = students.get(student_id);
        if (!student) continue;
        const makeup = (state.mk ?? []).find(item => item.sid === student_id && item.rd === date);
        const session_uid = makeup ? uuidV5('makeup-slot:' + makeup.id) : slot(student, date);
        add('attendance', { id: det.attendance(student_id, date, session_uid), student_id,
          local_date: date, session_uid, status: 'hadir', ticked_at: klToUtcIso(date, time),
          makeup_id: makeup ? det.makeup(student_id, makeup.orig, slot(student, makeup.orig)) : null });
      }
    }
  }
  for (const item of state.mk ?? []) {
    const student = students.get(item.sid);
    if (!student) continue;
    const original_session_uid = slot(student, item.orig);
    const id = det.makeup(item.sid, item.orig, original_session_uid);
    const makeupAttendanceId = item.rd ? det.attendance(item.sid, item.rd, uuidV5('makeup-slot:' + item.id)) : null;
    const done = rows.attendance.has(makeupAttendanceId);
    const originalAttendanceId = det.attendance(item.sid, item.orig, original_session_uid);
    if (!rows.attendance.has(originalAttendanceId)) {
      add('attendance', { id: originalAttendanceId, student_id: item.sid, local_date: item.orig,
        session_uid: original_session_uid, status: 'tak_hadir', ticked_at: null, makeup_id: null });
    }
    add('makeups', { id, student_id: item.sid, original_date: item.orig, original_session_uid,
      status: done ? 'done' : item.rd ? 'scheduled' : 'pending',
      scheduled_date: item.rd || null, start: item.rt || null, end: item.re || null, attendance_id: done ? makeupAttendanceId : null });
  }
  for (const [date, name] of Object.entries(state.hol ?? {})) add('holidays', { id: det.holiday(date), local_date: date, name: name.trim(), scope: 'class' });
  for (const [index, topic] of (state.uz ?? []).entries()) {
    add('uzur_topics', { id: topic.id, title: topic.t, kind: kinds[topic.k], sort: index + 1 });
  }
  for (const [student_id, progress] of Object.entries(state.uzc ?? {})) {
    if (!students.has(student_id)) continue;
    for (const [topic_id, date] of Object.entries(progress)) if (rows.uzur_topics.has(topic_id)) {
      add('uzur_progress', { id: det.uzurProgress(student_id, topic_id), student_id, topic_id, done_local_date: date });
    }
  }
  for (const event of state.v5Readings ?? []) {
    if (!students.has(event.student_id)) continue;
    add('reading_events', { id: event.id, student_id: event.student_id, surah: event.surah,
      ayah: event.ayah, record_type: readingTypes[event.type] ?? readingTypes[event.type?.replace(' ', '-')],
      note: '', recorded_at: event.at, local_date: localDateOf(event.at), source: 'app' });
  }
  add('settings', { key: 'notify', value: state.notify !== false });
  return rows;
}

function unchanged(existing, fields) {
  return existing && !existing.deleted_at && Object.entries(fields).every(([key, value]) =>
    JSON.stringify(existing[key]) === JSON.stringify(value));
}

async function persistPaymentChanges(app, t, before, state) {
  const repo = app.payments;
  const oldPaid = before?.paid ?? {};
  for (const month of new Set([...Object.keys(oldPaid), ...Object.keys(state.paid)])) {
    const previous = new Set(oldPaid[month] ?? []);
    const current = new Set(state.paid[month] ?? []);
    for (const student_id of new Set([...previous, ...current])) {
      if (previous.has(student_id) === current.has(student_id) ||
          !state.students.some(student => student.id === student_id)) continue;
      const rows = await t.getAllByIndex('payments', 'student_month', [student_id, month]);
      const payments = rows.filter(row => row.type === 'bayar');
      const voided = new Set(rows.filter(row => row.type === 'batal').map(row => row.void_of));
      const active = payments.find(row => !voided.has(row.id));
      const isPayment = current.has(student_id);
      if (isPayment === Boolean(active)) continue;
      const seq = isPayment ? Math.max(0, ...payments.map(row => row.seq)) + 1 : active.seq;
      const id = isPayment ? det.payment(student_id, month, seq) : det.voidOf(active.id);
      const timestamp = state.paidAt?.[month + '|' + student_id];
      const at = isPayment && timestamp ? legacyV4ToUtcIso(timestamp) : app.nowIso();
      const receipt = receiptNo(month, seq, id);
      await repo.save(t, repo.stamp({ id, student_id, month, seq, type: isPayment ? 'bayar' : 'batal',
        amount_sen: isPayment ? MONTHLY_FEE_SEN : -active.amount_sen, paid_at: at,
        paid_local_date: localDateOf(at), paid_local_time: timeKL(at),
        receipt_no: isPayment ? receipt : receipt.replace(/^RY/, 'RB'),
        void_of: isPayment ? null : active.id, void_reason: isPayment ? null : 'Dibatalkan melalui tab Yuran',
      }, null), null);
    }
  }
}

export async function openTracker(options) {
  const app = await createAppDb(options);
  const snapshot = await app.run(['meta'], 'readonly', tx => tx.get('meta', KEY));
  let revision = snapshot?.revision ?? 0;
  const repos = Object.fromEntries(tables.map(table => [table, new EntityRepo(app, table)]));
  const pullRepos = Object.fromEntries(tables.map(table => [table, new EntityRepo(app, table, { synced: false })]));
  let queue = Promise.resolve();
  return {
    initial: snapshot?.value,
    readPin: () => app.run(['pin_settings'], 'readonly', tx => tx.get('pin_settings', 'device-pin')),
    snapshotForRecovery: () => app.run(['snapshots'], 'readonly', async tx => {
      const before = await tx.get('snapshots', 'before-restore');
      if (before) return before.value;
      const daily = (await tx.getAll('snapshots')).filter(row => row.id.startsWith('daily-'));
      return daily.sort((a,b) => b.id.localeCompare(a.id))[0]?.value;
    }),
    writePin: value => app.run(['pin_settings'], 'readwrite', tx => value
      ? tx.put('pin_settings', { ...value, key: 'device-pin' })
      : tx.delete('pin_settings', 'device-pin')),
    async dailySnapshot(date) {
      const current = await this.readSync();
      if (!current.value) return;
      await app.run(['snapshots'], 'readwrite', async tx => {
        const id = 'daily-' + date;
        if (await tx.get('snapshots', id)) return;
        await tx.put('snapshots', { id, date, value: current.value });
        const daily = (await tx.getAll('snapshots')).filter(row => row.id.startsWith('daily-')).sort((a,b) => a.id.localeCompare(b.id));
        for (const row of daily.slice(0, -14)) await tx.delete('snapshots', row.id);
      });
    },
    paymentStatus: (studentId, month) => queue.then(() => app.payments.statusFor(studentId, month)),
    pendingOperations: limit => queue.then(() => app.run(['sync_outbox'], 'readonly',
      async tx => (await tx.getAllByIndex('sync_outbox', 'status', 'pending')).sort((a, b) => a.seq - b.seq).slice(0, limit))),
    acknowledgeOperation: (seq, id) => app.run(['sync_outbox'], 'readwrite', async tx => {
      const row = await tx.get('sync_outbox', seq);
      if (row?.op_id === id) await tx.delete('sync_outbox', seq);
    }),
    readSync() {
      return queue.then(() => app.run(['meta', 'payments'], 'readonly', async tx => {
        const entry = await tx.get('meta', KEY);
        const sync = entry?.cloud ?? { revision: 0, dirty: Boolean(entry) };
        return { ...sync, localRevision: entry?.revision ?? 0,
          value: entry ? { ...entry.value, ledger: await tx.getAll('payments') } : null };
      }));
    },
    adoptSync(remote, local, download) {
      if (download) return this.persist(remote.value, { remote, local });
      const operation = queue.then(() => app.run(['meta'], 'readwrite', async tx => {
        const entry = await tx.get('meta', KEY);
        if (entry) await tx.put('meta', { ...entry, cloud: { revision: remote.revision, base: remote.value,
          dirty: entry.revision !== local.localRevision } });
      }));
      queue = operation.catch(() => {});
      return operation;
    },
    persist(value, { remote, local, restore = false } = {}) {
      const next = structuredClone(value);
      const incomingLedger = next.ledger;
      delete next.ledger;
      const operation = queue.then(() => app.run([...tables, 'sync_outbox', 'meta', ...(restore ? ['snapshots'] : [])], 'readwrite', async tx => {
        const existing = await tx.get('meta', KEY);
        if ((existing?.revision ?? 0) !== revision) {
          throw new ConflictError('VIEW_CONFLICT', 'Data berubah di tab lain. Muat semula halaman sebelum meneruskan.');
        }
        if ((remote || restore) && revision !== local.localRevision) {
          throw new ConflictError('SYNC_RETRY', 'Perubahan baharu disimpan. Sync akan cuba lagi.');
        }
        if (restore && existing) await tx.put('snapshots', { id: 'before-restore', value: {
          ...existing.value, ledger: await tx.getAll('payments'),
        } });
        const rows = project(next.state, next.attendance);
        const priorKeys = existing?.keys ?? {};
        const legacyAttendanceIds = new Map();
        for (const [table, records] of Object.entries(rows)) {
          if (table === 'payments') continue;
          const repo = (remote ? pullRepos : repos)[table];
          for (const [id, fields] of [...records]) {
            if (table === "makeups" && legacyAttendanceIds.has(fields.attendance_id)) {
              fields.attendance_id = legacyAttendanceIds.get(fields.attendance_id);
            }
            let old = await tx.get(table, id);
            if (!old && table === "attendance") {
              const key = [fields.student_id, fields.local_date, fields.session_uid];
              [old] = await tx.getAllByIndex(table, "student_date_session", key);
              if (old) {
                legacyAttendanceIds.set(id, old.id);
                records.delete(id);
                fields.id = old.id;
                records.set(old.id, fields);
              }
            }
            if (unchanged(old, fields) || (table === 'reading_events' && old)) continue;
            if (table === 'settings') {
              await repo.save(tx, { ...fields, rev: (old?.rev ?? 0) + 1, updated_at: app.nowIso(),
                updated_by_device: app.deviceId, deleted_at: null }, old);
            } else await repo.save(tx, repo.stamp({ ...fields, deleted_at: null }, old), old);
          }
          if (table === 'reading_events') continue;
          for (const id of priorKeys[table] ?? []) {
            if (records.has(id)) continue;
            const old = await tx.get(table, id);
            if (old && !old.deleted_at) await repo.save(tx, repo.stamp({ ...old, deleted_at: app.nowIso() }, old), old, 'delete');
          }
        }
        if (remote || restore) {
          for (const row of incomingLedger) {
            const old = await tx.get('payments', row.id);
            if (!old) await (restore ? repos : pullRepos).payments.save(tx, row, null);
            else if (!unchanged(old, row)) throw new ConflictError('LEDGER_CONFLICT', 'Rekod bayaran bercanggah.');
          }
        } else await persistPaymentChanges(app, tx, existing?.value.state, next.state);
        const keys = Object.fromEntries(Object.entries(rows).map(([table, records]) => [table, [...records.keys()]]));
        await tx.put('meta', { key: KEY, revision: revision + 1, value: next, keys,
          cloud: { revision: remote?.revision ?? existing?.cloud?.revision ?? 0,
            base: remote?.value ?? existing?.cloud?.base ?? null, dirty: !remote } });
      })).then(() => { revision++; return next; });
      queue = operation.catch(() => {});
      return operation;
    },
    close: () => app.close(),
  };
}

export function addReading(state, student, type, surah, ayah, at) {
  if (!ayah) return;
  const events = state.v5Readings ??= [];
  events.push({ id: newId(), student_id: student.id, type, surah, ayah, at });
}



