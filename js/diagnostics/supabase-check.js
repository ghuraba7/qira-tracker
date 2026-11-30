// Semakan kebolehcapaian Supabase DARI HOS STATIK (cth. GitHub Pages). Hanya menggunakan kunci awam (anon/publishable).
// Kunci rahsia (service_role / sb_secret_) DITOLAK dan TIDAK dihantar ke mana-mana.
const b64urlDecode = (s) => {
  const pad = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  if (typeof atob === 'function') return decodeURIComponent(escape(atob(pad)));
  return Buffer.from(pad, 'base64').toString('utf8');
};
export function decodeJwtPayload(token) {
  try { const p = String(token).split('.'); if (p.length !== 3) return null; return JSON.parse(b64urlDecode(p[1])); } catch { return null; }
}
export function classifyKey(key) {
  const k = String(key || '').trim();
  if (!k) return { kind: 'kosong', safe: false };
  if (k.startsWith('sb_secret_')) return { kind: 'secret', safe: false };
  if (k.startsWith('sb_publishable_')) return { kind: 'publishable', safe: true };
  const p = decodeJwtPayload(k);
  if (p && p.role === 'service_role') return { kind: 'service_role', safe: false };
  if (p && p.role === 'anon') return { kind: 'anon', safe: true, ref: p.ref };
  return { kind: 'tidak_dikenali', safe: false };
}
export function normalizeUrl(u) {
  let url; try { url = new URL(String(u).trim()); } catch { return { ok: false, reason: 'URL tidak sah' }; }
  if (url.protocol !== 'https:') return { ok: false, reason: 'Mesti https' };
  return { ok: true, base: url.origin, supabaseHost: url.hostname.endsWith('.supabase.co') };
}

async function timedFetch(fetchImpl, url, init, timeoutMs) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
  try { return await fetchImpl(url, { ...init, signal: ctl?.signal }); } finally { if (t) clearTimeout(t); }
}

export async function checkSupabase({ url, anonKey, fetchImpl = globalThis.fetch, timeoutMs = 8000, origin = globalThis.location?.origin ?? '(tidak diketahui)' } = {}) {
  const checks = [];
  const add = (id, label, status, detail) => checks.push({ id, label, status, detail });
  const u = normalizeUrl(url);
  add('url', 'Format URL projek', u.ok ? (u.supabaseHost ? 'pass' : 'warn') : 'fail', u.ok ? (u.supabaseHost ? u.base : 'Domain bukan *.supabase.co (sah jika domain tersuai)') : u.reason);
  const key = classifyKey(anonKey);
  const keyMsg = { kosong: 'Kunci awam belum diisi', secret: 'BAHAYA: ini kunci RAHSIA (sb_secret_). Jangan letak dalam aplikasi atau repositori. Pemeriksaan dihentikan.', service_role: 'BAHAYA: ini kunci service_role. Jangan letak dalam aplikasi atau repositori. Pemeriksaan dihentikan.', tidak_dikenali: 'Format kunci tidak dikenali (jangkaan: anon JWT atau sb_publishable_...)', anon: 'Kunci anon (awam): selamat jika RLS dihidupkan', publishable: 'Kunci publishable (awam): selamat jika RLS dihidupkan' }[key.kind];
  add('key', 'Jenis kunci API', key.safe ? 'pass' : 'fail', keyMsg);
  if (!u.ok || !key.safe) return finish(checks, origin, true);

  const publicKey = String(anonKey).trim();
  const hdr = { apikey: publicKey, Accept: 'application/json' };
  const net = async (id, label, path, okFn) => {
    try {
      const headers = path.startsWith('/rest') && key.kind === 'anon'
        ? { ...hdr, Authorization: `Bearer ${publicKey}` }
        : hdr;
      const r = await timedFetch(fetchImpl, `${u.base}${path}`, { method: 'GET', headers }, timeoutMs);
      let body = null; try { body = await r.clone().json(); } catch { /* bukan JSON */ }
      const res = okFn(r, body);
      add(id, label, res.status, res.detail);
      return { r, body };
    } catch (e) {
      const aborted = e && (e.name === 'AbortError');
      add(id, label, 'fail', aborted ? `Tamat masa (${timeoutMs} ms)` : `Permintaan gagal sebelum respons (${e?.name || 'Ralat'}). Punca biasa: tiada internet, URL salah, atau CORS disekat. Asal halaman: ${origin}`);
      return null;
    }
  };
  await net('auth_health', 'Auth: kesihatan perkhidmatan', '/auth/v1/health', (r) => r.ok ? { status: 'pass', detail: `HTTP ${r.status}` } : { status: 'fail', detail: r.status === 401 || r.status === 403 ? `HTTP ${r.status}: kunci tidak diterima` : `HTTP ${r.status}` });
  const s = await net('auth_settings', 'Auth: tetapan awam', '/auth/v1/settings', (r, b) => {
    if (!r.ok) return { status: 'fail', detail: `HTTP ${r.status}` };
    if (!b || typeof b !== 'object') return { status: 'warn', detail: 'Respons bukan JSON; tetapan tidak dapat dibaca' };
    return { status: 'pass', detail: 'Tetapan dibaca' };
  });
  if (s && s.body && typeof s.body === 'object') {
    const b = s.body;
    if (typeof b.disable_signup === 'boolean') add('signup', 'Pendaftaran awam dimatikan', b.disable_signup ? 'pass' : 'fail', b.disable_signup ? 'Ya' : 'TIDAK: sesiapa boleh mendaftar. Matikan di Dashboard > Authentication.');
    else add('signup', 'Pendaftaran awam dimatikan', 'warn', 'Medan disable_signup tiada dalam respons; semak di Dashboard.');
    const ext = b.external && typeof b.external === 'object' ? b.external : null;
    if (ext) {
      add('email_provider', 'Penyedia e-mel dihidupkan', ext.email === true ? 'pass' : 'fail', ext.email === true ? 'Ya' : 'Tidak: log masuk e-mel + kata laluan tidak akan berfungsi');
      const others = Object.entries(ext).filter(([k, v]) => k !== 'email' && v === true).map(([k]) => k);
      add('other_providers', 'Penyedia lain dimatikan', others.length ? 'warn' : 'pass', others.length ? `Dihidupkan: ${others.join(', ')}` : 'Tiada');
    }
  }
  await net('rest', 'REST (PostgREST) boleh dicapai', '/rest/v1/', (r) => (r.ok || r.status === 401 || r.status === 404) ? { status: 'pass', detail: `HTTP ${r.status} (pelayan membalas)` } : { status: 'fail', detail: `HTTP ${r.status}` });
  return finish(checks, origin, false);
}
function finish(checks, origin, stopped) {
  const fails = checks.filter((c) => c.status === 'fail').length;
  const warns = checks.filter((c) => c.status === 'warn').length;
  return { ok: fails === 0, stopped, origin, fails, warns, checks, note: 'Keputusan ini hanya sah untuk asal halaman yang menjalankan semakan. CORS dibuktikan oleh permintaan yang berjaya daripada pelayar.' };
}

// Semakan keupayaan pelayar untuk seni bina local-first.
export async function checkBrowserCapabilities(env = globalThis) {
  const out = [];
  const add = (id, label, status, detail) => out.push({ id, label, status, detail });
  add('secure', 'Konteks selamat (HTTPS/localhost)', env.isSecureContext ? 'pass' : 'fail', String(!!env.isSecureContext));
  add('idb', 'IndexedDB', env.indexedDB ? 'pass' : 'fail', env.indexedDB ? 'Tersedia' : 'Tiada');
  add('subtle', 'crypto.subtle (SHA-256 untuk checksum)', env.crypto?.subtle ? 'pass' : 'fail', env.crypto?.subtle ? 'Tersedia' : 'Tiada');
  add('uuid', 'crypto.randomUUID', typeof env.crypto?.randomUUID === 'function' ? 'pass' : 'warn', typeof env.crypto?.randomUUID === 'function' ? 'Tersedia' : 'Guna ganti getRandomValues');
  add('sw', 'Service Worker (offline)', env.navigator && 'serviceWorker' in env.navigator ? 'pass' : 'warn', 'serviceWorker' in (env.navigator || {}) ? 'Tersedia' : 'Tiada');
  try {
    const est = await env.navigator?.storage?.estimate?.();
    add('quota', 'Anggaran kuota storan', est ? 'pass' : 'warn', est ? `guna ${Math.round((est.usage || 0) / 1024)} KB daripada ${Math.round((est.quota || 0) / 1048576)} MB` : 'Tidak tersedia');
    const persisted = await env.navigator?.storage?.persisted?.();
    add('persist', 'Storan kekal (tidak dibuang pelayar)', persisted ? 'pass' : 'warn', persisted ? 'Ya' : 'Belum diminta/diberi (akan diminta dalam Fasa 7)');
  } catch { add('quota', 'Anggaran kuota storan', 'warn', 'Gagal dibaca'); }
  return out;
}
