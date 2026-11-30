// Skema IndexedDB (versi 1). Cermin skema Postgres dalam supabase/schema.sql (disemak oleh ujian).
// Setiap kunci unik di sini menjadi asas pencegahan rekod berganda (termasuk antara peranti selepas segerak).
const idx = (name, keyPath, unique = false) => ({ name, keyPath, unique });

export const STORES = [
  { name: 'students', keyPath: 'id', indexes: [idx('created_at', 'created_at')] },
  { name: 'registrations', keyPath: 'id', indexes: [idx('student_id', 'student_id'), idx('month', 'month'), idx('student_month', ['student_id', 'month'], true)] },
  { name: 'attendance', keyPath: 'id', indexes: [idx('student_id', 'student_id'), idx('local_date', 'local_date'), idx('student_date', ['student_id', 'local_date']), idx('student_date_session', ['student_id', 'local_date', 'session_uid'], true)] },
  { name: 'payments', keyPath: 'id', indexes: [idx('student_id', 'student_id'), idx('month', 'month'), idx('student_month', ['student_id', 'month']), idx('receipt_no', 'receipt_no', true), idx('student_month_seq_type', ['student_id', 'month', 'seq', 'type'], true), idx('void_of', 'void_of', true)] },
  { name: 'makeups', keyPath: 'id', indexes: [idx('student_id', 'student_id'), idx('status', 'status'), idx('orig', ['student_id', 'original_date', 'original_session_uid'], true)] },
  { name: 'holidays', keyPath: 'id', indexes: [idx('local_date', 'local_date', true)] },
  { name: 'reading_events', keyPath: 'id', indexes: [idx('student_id', 'student_id'), idx('student_date', ['student_id', 'local_date']), idx('student_recorded', ['student_id', 'recorded_at'])] },
  { name: 'daily_notes', keyPath: 'id', indexes: [idx('student_id', 'student_id'), idx('student_date', ['student_id', 'local_date'], true)] },
  { name: 'uzur_topics', keyPath: 'id', indexes: [idx('sort', 'sort')] },
  { name: 'uzur_progress', keyPath: 'id', indexes: [idx('student_id', 'student_id'), idx('topic_id', 'topic_id'), idx('student_topic', ['student_id', 'topic_id'], true)] },
  { name: 'settings', keyPath: 'key', indexes: [] },
  // Tempatan sahaja (tidak disegerak ke awan)
  { name: 'sync_outbox', keyPath: 'seq', autoIncrement: true, indexes: [idx('op_id', 'op_id', true), idx('status', 'status')] },
  { name: 'sync_state', keyPath: 'key', indexes: [] },
  { name: 'device_info', keyPath: 'key', indexes: [] },
  { name: 'pin_settings', keyPath: 'key', indexes: [] },
  { name: 'snapshots', keyPath: 'id', indexes: [] },
  { name: 'app_log', keyPath: 'seq', autoIncrement: true, indexes: [] },
  { name: 'meta', keyPath: 'key', indexes: [] },
];
export const LOCAL_ONLY = ['sync_outbox', 'sync_state', 'device_info', 'pin_settings', 'snapshots', 'app_log', 'meta'];
export const SYNCED_STORES = STORES.map((s) => s.name).filter((n) => !LOCAL_ONLY.includes(n));
