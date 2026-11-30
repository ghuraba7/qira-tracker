// Bukti kebebasan daripada zon masa peranti: jalankan skrip yang sama di bawah beberapa zon TZ berbeza.
import { test, assert } from '../mini.js';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const mod = fileURLToPath(new URL('../../js/core/time-kl.js', import.meta.url));
const script = `import(${JSON.stringify('file://' + mod)}).then(t=>{const i='2026-11-30T16:30:00Z';console.log(JSON.stringify([t.localDateOf(i),t.timeKL(i),new Date(i).getHours(),new Date(i).toISOString().slice(0,7)]))})`;
test('KL: keputusan sama di bawah TZ New_York, Los_Angeles, Auckland, UTC, Kuala_Lumpur', () => {
  const out = {};
  for (const tz of ['America/New_York', 'America/Los_Angeles', 'Pacific/Auckland', 'UTC', 'Asia/Kuala_Lumpur']) {
    const r = spawnSync(process.execPath, ['-e', script], { env: { ...process.env, TZ: tz }, encoding: 'utf8' });
    assert.eq(r.status, 0, `${tz}: ${r.stderr}`); out[tz] = JSON.parse(r.stdout);
  }
  const kl = out['Asia/Kuala_Lumpur'];
  for (const [tz, v] of Object.entries(out)) { assert.eq(v[0], '2026-12-01', `${tz} tarikh KL`); assert.eq(v[1], '00:30', `${tz} masa KL`); }
  const hours = new Set(Object.values(out).map((v) => v[2]));
  assert.ok(hours.size > 1, 'jam tempatan peranti memang berbeza antara zon (ujian bermakna)');
  assert.eq(kl[0], '2026-12-01');
}, { needs: 'node' });
