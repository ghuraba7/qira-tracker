// Senarai fail ujian. Pelayar menjalankan semua; Node melangkau ujian yang memerlukan IndexedDB.
export const SHARED = [
  './core/ids.test.js', './core/time-kl.test.js', './core/phone.test.js', './core/errors-logger.test.js', './core/quran-validate.test.js',
  './core/holidays.test.js', './diagnostics/supabase-check.test.js',
  './db/driver.test.js', './db/students-registrations.test.js', './db/attendance.test.js', './db/payments.test.js', './db/events-misc.test.js',
];
export const NODE_ONLY = ['./core/time-kl-tz.node.test.js', './db/schema-sql.node.test.js'];
