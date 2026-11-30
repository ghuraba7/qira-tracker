// Pintu masuk lapisan data V5: createAppDb() membuka IndexedDB dan menyediakan semua repositori.
import { openDatabase } from './idb-driver.js';
import { STORES, SYNCED_STORES } from './schema.js';
import { DB_NAME, SCHEMA_VERSION } from '../core/constants.js';
import { newId } from '../core/ids.js';
import { nowUtcIso } from '../core/time-kl.js';
import { mapStorageError } from '../core/errors.js';
import { StudentsRepo } from './repos/students.js';
import { RegistrationsRepo } from './repos/registrations.js';
import { AttendanceRepo } from './repos/attendance.js';
import { PaymentsRepo } from './repos/payments.js';
import { ReadingEventsRepo } from './repos/reading-events.js';
import { DailyNotesRepo } from './repos/daily-notes.js';
import { MakeupsRepo } from './repos/makeups.js';
import { ClassHolidaysRepo } from './repos/class-holidays.js';
import { UzurTopicsRepo, UzurProgressRepo } from './repos/uzur.js';
import { SettingsRepo } from './repos/settings.js';
import { AppLogRepo } from './repos/app-log.js';

export class AppDb {
  constructor(database, { logger = null } = {}) {
    this.database = database; this.logger = logger; this.deviceId = null;
    this.students = new StudentsRepo(this); this.registrations = new RegistrationsRepo(this);
    this.attendance = new AttendanceRepo(this); this.payments = new PaymentsRepo(this);
    this.readingEvents = new ReadingEventsRepo(this); this.dailyNotes = new DailyNotesRepo(this);
    this.makeups = new MakeupsRepo(this); this.classHolidays = new ClassHolidaysRepo(this);
    this.uzurTopics = new UzurTopicsRepo(this); this.uzurProgress = new UzurProgressRepo(this);
    this.settings = new SettingsRepo(this); this.appLog = new AppLogRepo(this);
  }
  nowIso() { return nowUtcIso(); }
  async run(storeNames, mode, fn) {
    try { return await this.database.run(storeNames, mode, fn); } catch (e) {
      const err = mapStorageError(e);
      if (this.logger && err.code !== 'VALIDATION') this.logger.error(err, { stores: storeNames, mode });
      throw err;
    }
  }
  async _init() {
    this.deviceId = await this.run(['device_info', 'meta'], 'readwrite', async (t) => {
      let d = await t.get('device_info', 'device_id');
      if (!d) { d = { key: 'device_id', value: newId(), created_at: this.nowIso() }; await t.put('device_info', d); }
      const m = await t.get('meta', 'schema_version');
      if (!m) await t.put('meta', { key: 'schema_version', value: SCHEMA_VERSION });
      return d.value;
    });
    return this;
  }
  async schemaVersion() { return this.run(['meta'], 'readonly', async (t) => (await t.get('meta', 'schema_version'))?.value ?? null); }
  async counts() {
    return this.run(STORES.map((s) => s.name), 'readonly', async (t) => {
      const o = {}; for (const s of STORES) o[s.name] = await t.count(s.name); return o;
    });
  }
  async pendingOutbox() { return this.run(['sync_outbox'], 'readonly', (t) => t.getAllByIndex('sync_outbox', 'status', 'pending')); }
  close() { this.database.close(); }
}

export async function createAppDb({ name = DB_NAME, factory = globalThis.indexedDB, logger = null, blockedMs } = {}) {
  let database;
  try { database = await openDatabase({ name, version: SCHEMA_VERSION, stores: STORES, factory, blockedMs }); } catch (e) { throw mapStorageError(e); }
  return new AppDb(database, { logger })._init();
}
export { SYNCED_STORES, STORES, SCHEMA_VERSION };
