import { MAX_APP_LOG } from '../../core/constants.js';

// Log ralat tempatan sahaja (tidak disegerak). Dipangkas kepada MAX_APP_LOG entri terkini.
export class AppLogRepo {
  constructor(app) { this.app = app; }
  async append(entry) {
    return this.app.run(['app_log'], 'readwrite', async (t) => {
      await t.add('app_log', { ...entry, at: entry.at || this.app.nowIso() });
      const n = await t.count('app_log');
      if (n > MAX_APP_LOG) {
        const all = await t.getAll('app_log');
        for (const r of all.slice(0, n - MAX_APP_LOG)) await t.delete('app_log', r.seq);
      }
    });
  }
  list() { return this.app.run(['app_log'], 'readonly', (t) => t.getAll('app_log')); }
}
