import { checkSupabase, checkBrowserCapabilities } from './supabase-check.js';
import { nowKL } from '../core/time-kl.js';
import { createAppDb } from '../db/index.js';
import { createLogger } from '../core/logger.js';

const $ = (s) => document.querySelector(s);
const ICON = { pass: 'LULUS', warn: 'AMARAN', fail: 'GAGAL', skip: '-' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const render = (el, rows) => { el.innerHTML = rows.map((c) => `<li class="${c.status}"><b>${ICON[c.status]}</b> ${esc(c.label)}<br><small>${esc(c.detail)}</small></li>`).join(''); };

async function init() {
  try { const m = await import('../../config/config.js'); const c = m.default || {}; if (c.supabaseUrl) $('#url').value = c.supabaseUrl; if (c.supabaseAnonKey) $('#key').value = c.supabaseAnonKey; $('#cfg').textContent = 'config/config.js dimuat.'; }
  catch { $('#cfg').textContent = 'config/config.js tiada; isi manual di bawah (tidak disimpan).'; }
  $('#kl').textContent = `Masa Malaysia sekarang: ${nowKL().date} ${nowKL().time}`;
  render($('#cap'), await checkBrowserCapabilities());
  $('#run').addEventListener('click', async () => {
    $('#run').disabled = true; $('#out').innerHTML = '<li>Menjalankan...</li>';
    const r = await checkSupabase({ url: $('#url').value, anonKey: $('#key').value });
    render($('#out'), r.checks);
    $('#sum').textContent = r.stopped ? 'DIHENTIKAN: betulkan kunci/URL dahulu.' : `${r.ok ? 'Tiada kegagalan' : r.fails + ' kegagalan'}, ${r.warns} amaran. ${r.note}`;
    $('#run').disabled = false;
  });
  $('#dbtest').addEventListener('click', async () => {
    const log = createLogger(); let db;
    try {
      db = await createAppDb({ name: 'tracker-mengaji-v5-diagnostik', logger: log });
      const s = await db.students.create({ name: 'Pelajar Ujian Diagnostik' });
      const back = await db.students.getById(s.id);
      if (!back || back.name !== 'Pelajar Ujian Diagnostik') throw new Error('Baca semula gagal');
      $('#dbout').textContent = `IndexedDB berfungsi: tulis dan baca semula berjaya (versi skema ${await db.schemaVersion()}). Pangkalan ujian ini berasingan daripada data sebenar.`;
      db.close(); indexedDB.deleteDatabase('tracker-mengaji-v5-diagnostik');
    } catch (e) { $('#dbout').textContent = `GAGAL: ${e.code || e.name}: ${e.message}`; }
  });
}
init();
