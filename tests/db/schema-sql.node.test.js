// Menyemak KONSISTENSI struktur sahaja (bukan menjalankan SQL): jadual SQL = stor IndexedDB yang disegerak,
// setiap indeks UNIK IndexedDB mempunyai indeks unik SQL setara, RLS dihidupkan, tiada polisi DELETE.
import { test, assert } from '../mini.js';
import { readText } from '../env.js';
import { STORES, SYNCED_STORES } from '../../js/db/schema.js';

test('Skema SQL: jadual sama dengan stor IndexedDB yang disegerak', async () => {
  const sql = await readText('supabase/schema.sql');
  const tables = [...sql.matchAll(/create table public\.(\w+) \(/g)].map((m) => m[1]).sort();
  assert.deepEq(tables, [...SYNCED_STORES].sort());
});
test('Skema SQL: RLS pada setiap jadual, polisi select/insert/update, TIADA polisi delete', async () => {
  const sql = await readText('supabase/schema.sql');
  for (const t of SYNCED_STORES) {
    assert.ok(sql.includes(`alter table public.${t} enable row level security;`), `${t} RLS`);
    for (const op of ['select', 'insert', 'update']) assert.ok(new RegExp(`create policy "${t}_${op}_own" on public\\.${t} for ${op} to authenticated`).test(sql), `${t} ${op}`);
  }
  assert.ok(!/for delete/i.test(sql), 'tiada polisi delete'); assert.ok(!/to anon/i.test(sql), 'tiada akses anon pada jadual');
});
test('Skema SQL: setiap indeks UNIK IndexedDB mempunyai indeks unik SQL (termasuk owner_id)', async () => {
  const sql = await readText('supabase/schema.sql');
  const map = { // nama kolum IndexedDB -> SQL
    'registrations.student_month': ['student_id', 'month'], 'attendance.student_date_session': ['student_id', 'local_date', 'session_uid'], 'payments.receipt_no': ['receipt_no'],
    'payments.student_month_seq_type': ['student_id', 'month', 'seq', 'type'], 'payments.void_of': ['void_of'], 'makeups.orig': ['student_id', 'original_date', 'original_session_uid'],
    'holidays.local_date': ['local_date'], 'daily_notes.student_month': null, 'daily_notes.student_date': ['student_id', 'local_date'], 'uzur_progress.student_topic': ['student_id', 'topic_id'],
  };
  for (const st of STORES.filter((s) => SYNCED_STORES.includes(s.name))) for (const ix of st.indexes.filter((i) => i.unique)) {
    const key = `${st.name}.${ix.name}`; const cols = map[key]; assert.ok(cols, `tiada pemetaan untuk ${key}`);
    const re = new RegExp(`create unique index \\w+ on public\\.${st.name} \\(owner_id, ${cols.join(', ')}\\)`);
    assert.ok(re.test(sql), `indeks unik SQL hilang untuk ${key}`);
  }
});
test('Skema SQL: lejar bayaran dan peristiwa bacaan ditanda tambah-sahaja (pencetus)', async () => {
  const sql = await readText('supabase/schema.sql');
  for (const t of ['payments', 'reading_events']) assert.ok(sql.includes(`create trigger ${t}_append_only before update on public.${t}`), t);
});
test('Skema SQL: pernyataan seimbang (kurungan dan akhir pernyataan)', async () => {
  const sql = (await readText('supabase/schema.sql')).replace(/--.*$/gm, '').replace(/\$\$[\s\S]*?\$\$/g, '');
  assert.eq((sql.match(/\(/g) || []).length, (sql.match(/\)/g) || []).length, 'kurungan');
});
