import { ValidationError } from './errors.js';
import { isUuid } from './ids.js';
import { isValidDate, isValidMonth, isValidTime } from './time-kl.js';
import { AYAH_COUNTS } from './quran-meta.js';

const integer = (value, min, max = 2147483647) => Number.isInteger(value) && value >= min && value <= max;
const instant = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const optional = (check) => (value) => value === null || check(value);
const string = (min, max) => (value) => typeof value === 'string' && [...value].length >= min && [...value].length <= max;
const trimmed = (min, max) => (value) => string(min, max)(value) && value === value.trim();
const oneOf = (...values) => (value) => values.includes(value);
const reference = { student_id: isUuid };
const dated = { ...reference, local_date: isValidDate };

function validSessions(sessions) {
  if (!Array.isArray(sessions) || !integer(sessions.length, 1, 14)) return false;
  const ids = new Set();
  const slots = new Set();
  for (const session of sessions) {
    if (!session || !isUuid(session.session_uid) || !integer(session.weekday, 0, 6) ||
        !isValidTime(session.start) || !isValidTime(session.end) || session.start >= session.end) return false;
    const slot = [session.weekday, session.start].join('/');
    if (ids.has(session.session_uid) || slots.has(slot)) return false;
    ids.add(session.session_uid);
    slots.add(slot);
  }
  return true;
}
const fields = {
  students: { name: trimmed(1, 120), phone: optional((v) => typeof v === 'string' && /^60[1-9]\d{7,9}$/.test(v)), archived_at: optional(instant), archive_reason: optional(string(0, 200)) },
  registrations: { ...reference, month: isValidMonth, sessions: validSessions },
  attendance: { ...dated, session_uid: isUuid, status: oneOf('hadir', 'tak_hadir'), ticked_at: optional(instant), makeup_id: optional(isUuid) },
  payments: { ...reference, month: isValidMonth, seq: (v) => integer(v, 1), type: oneOf('bayar', 'batal'), amount_sen: (v) => integer(v, -2147483647), paid_at: instant, paid_local_date: isValidDate, paid_local_time: isValidTime, receipt_no: trimmed(1, 80), void_of: optional(isUuid), void_reason: optional(trimmed(3, 1000)) },
  makeups: { ...reference, original_date: isValidDate, original_session_uid: isUuid, status: oneOf('pending', 'scheduled', 'done', 'cancelled'), scheduled_date: optional(isValidDate), start: optional(isValidTime), end: optional(isValidTime), attendance_id: optional(isUuid) },
  holidays: { local_date: isValidDate, name: trimmed(1, 100), scope: oneOf('class') },
  reading_events: { ...dated, surah: (v) => integer(v, 1, 114), ayah: (v) => integer(v, 1, 286), record_type: oneOf('pra_tahsin','tahsin','sabaq','pra_sabaq','sabqi','mukhtar'), note: string(0, 1000), recorded_at: instant, source: oneOf('app','v4_baseline') },
  daily_notes: { ...dated, text: trimmed(1, 2000) },
  uzur_topics: { title: trimmed(1, 120), kind: oneOf('kisah_quran','sirah','ilmu'), sort: (v) => integer(v, 0) },
  uzur_progress: { ...reference, topic_id: isUuid, done_local_date: isValidDate },
  settings: { key: trimmed(1, 120), value: (v) => v !== undefined },
};
export function validateRow(store, row) {
  if (!Object.hasOwn(fields, store) || !row || typeof row !== 'object') {
    throw new ValidationError([{ field: 'row', msg: 'Rekod atau jadual tidak sah.' }]);
  }
  const shape = {
    ...(store === 'settings' ? {} : { id: isUuid, created_at: instant }),
    rev: (v) => integer(v, 1),
    updated_at: instant,
    updated_by_device: isUuid,
    deleted_at: optional(instant),
    ...fields[store],
  };
  const issues = [];
  const check = (field, ok) => { if (!ok) issues.push({ field, msg: 'Nilai tidak sah.' }); };
  for (const [field, test] of Object.entries(shape)) check(field, test(row[field]));
  if (store === 'attendance') check('ticked_at', (row.status === 'hadir') === (row.ticked_at !== null));
  if (store === 'reading_events') check('ayah', row.ayah <= AYAH_COUNTS[row.surah - 1]);
  if (store === 'payments') {
    check('amount_sen', row.type === 'bayar' ? row.amount_sen > 0 : row.amount_sen < 0);
    check('void_of', row.type === 'bayar' ? row.void_of === null && row.void_reason === null : !!row.void_of && !!row.void_reason);
  }
  if (store === 'makeups' && row.status === 'scheduled') {
    check('scheduled_date', !!row.scheduled_date && !!row.start && !!row.end && row.start < row.end);
  }
  if (issues.length) throw new ValidationError(issues);
  return row;
}

