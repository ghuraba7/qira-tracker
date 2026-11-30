import { test, assert } from '../mini.js';
import { checkSupabase, classifyKey, decodeJwtPayload, normalizeUrl, checkBrowserCapabilities } from '../../js/diagnostics/supabase-check.js';

const b64u = (o) => btoa(JSON.stringify(o)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (payload) => `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u(payload)}.firma`;
const ANON = jwt({ role: 'anon', ref: 'abcd' }); const SERVICE = jwt({ role: 'service_role', ref: 'abcd' });
const URL_OK = 'https://abcd.supabase.co';
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
function mockFetch(routes) { const calls = []; const f = async (u, init) => { calls.push(u); const path = new URL(u).pathname; const r = routes[path]; if (!r) return json({}, 404); return typeof r === 'function' ? r(init) : r.clone(); }; f.calls = calls; return f; }
const healthy = () => ({ '/auth/v1/health': json({ status: 'ok' }), '/auth/v1/settings': json({ disable_signup: true, external: { email: true, google: false } }), '/rest/v1/': json({}, 200) });
const byId = (r, id) => r.checks.find((c) => c.id === id);

test('Kunci: kelas anon / publishable selamat; service_role / secret ditolak', () => {
  assert.eq(classifyKey(ANON).kind, 'anon'); assert.eq(classifyKey('sb_publishable_xyz').safe, true);
  assert.eq(classifyKey(SERVICE).kind, 'service_role'); assert.eq(classifyKey(SERVICE).safe, false);
  assert.eq(classifyKey('sb_secret_abc').safe, false); assert.eq(classifyKey('').safe, false); assert.eq(classifyKey('rawak').kind, 'tidak_dikenali');
  assert.eq(decodeJwtPayload(ANON).role, 'anon'); assert.eq(decodeJwtPayload('bukan.jwt'), null);
});
test('URL: hanya https; domain tersuai beri amaran', () => {
  assert.eq(normalizeUrl('http://abcd.supabase.co').ok, false); assert.eq(normalizeUrl('bukan url').ok, false);
  assert.deepEq([normalizeUrl(URL_OK).ok, normalizeUrl(URL_OK).supabaseHost], [true, true]); assert.eq(normalizeUrl('https://db.contoh.my').supabaseHost, false);
});
test('Semakan sihat: semua lulus, pendaftaran awam dimatikan', async () => {
  const r = await checkSupabase({ url: URL_OK, anonKey: ANON, fetchImpl: mockFetch(healthy()), origin: 'https://user.github.io' });
  assert.eq(r.ok, true); assert.eq(r.fails, 0); assert.eq(byId(r, 'signup').status, 'pass'); assert.eq(byId(r, 'email_provider').status, 'pass'); assert.eq(byId(r, 'other_providers').status, 'pass');
});
test('Pendaftaran awam masih terbuka = GAGAL; penyedia lain dihidupkan = amaran', async () => {
  const routes = healthy(); routes['/auth/v1/settings'] = json({ disable_signup: false, external: { email: true, github: true } });
  const r = await checkSupabase({ url: URL_OK, anonKey: ANON, fetchImpl: mockFetch(routes) });
  assert.eq(r.ok, false); assert.eq(byId(r, 'signup').status, 'fail'); assert.eq(byId(r, 'other_providers').status, 'warn');
});
test('Kunci service_role: pemeriksaan DIHENTIKAN dan TIADA permintaan rangkaian dihantar', async () => {
  const f = mockFetch(healthy());
  for (const key of [SERVICE, 'sb_secret_abc']) {
    const r = await checkSupabase({ url: URL_OK, anonKey: key, fetchImpl: f });
    assert.eq(r.ok, false); assert.eq(r.stopped, true); assert.eq(byId(r, 'key').status, 'fail'); assert.ok(/BAHAYA/.test(byId(r, 'key').detail));
  }
  assert.eq(f.calls.length, 0, 'tiada fetch');
});
test('Ralat rangkaian/CORS: dilaporkan jelas, bukan ranap', async () => {
  const r = await checkSupabase({ url: URL_OK, anonKey: ANON, fetchImpl: async () => { throw new TypeError('Failed to fetch'); }, origin: 'https://user.github.io' });
  assert.eq(r.ok, false); assert.ok(/CORS/.test(byId(r, 'auth_health').detail)); assert.ok(/user\.github\.io/.test(byId(r, 'auth_health').detail));
});
test('Tamat masa dikesan (AbortController)', async () => {
  const slow = (u, init) => new Promise((_, rej) => { init.signal.addEventListener('abort', () => rej(Object.assign(new Error('abort'), { name: 'AbortError' }))); });
  const r = await checkSupabase({ url: URL_OK, anonKey: ANON, fetchImpl: slow, timeoutMs: 40 });
  assert.ok(/Tamat masa/.test(byId(r, 'auth_health').detail));
});
test('Kunci ditolak (401) dan URL salah (404) dibezakan', async () => {
  const r1 = await checkSupabase({ url: URL_OK, anonKey: ANON, fetchImpl: mockFetch({ '/auth/v1/health': json({}, 401), '/auth/v1/settings': json({}, 401), '/rest/v1/': json({}, 401) }) });
  assert.ok(/kunci tidak diterima/.test(byId(r1, 'auth_health').detail));
  const r2 = await checkSupabase({ url: URL_OK, anonKey: ANON, fetchImpl: mockFetch({}) }); assert.eq(byId(r2, 'auth_health').status, 'fail');
});
test('Respons settings tanpa medan dijangka: amaran, bukan andaian', async () => {
  const routes = healthy(); routes['/auth/v1/settings'] = json({ lain: 1 });
  const r = await checkSupabase({ url: URL_OK, anonKey: ANON, fetchImpl: mockFetch(routes) }); assert.eq(byId(r, 'signup').status, 'warn');
});
test('Keupayaan pelayar: persekitaran palsu dinilai betul', async () => {
  const full = await checkBrowserCapabilities({ isSecureContext: true, indexedDB: {}, crypto: { subtle: {}, randomUUID() {} }, navigator: { serviceWorker: {}, storage: { estimate: async () => ({ usage: 2048, quota: 5 * 1048576 }), persisted: async () => false } } });
  assert.eq(full.find((c) => c.id === 'idb').status, 'pass'); assert.eq(full.find((c) => c.id === 'persist').status, 'warn');
  const bare = await checkBrowserCapabilities({ crypto: {}, navigator: {} }); assert.eq(bare.find((c) => c.id === 'idb').status, 'fail'); assert.eq(bare.find((c) => c.id === 'secure').status, 'fail');
});
