import { projectUrl, publicKey } from './config.js';

const key = 'qira-owner-session-v1';
export function createSession({ storage = localStorage, fetcher = fetch } = {}) {
  let session = null;
  let refresh;
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(key) : null;
  function clear() { session = null; storage.removeItem(key); }
  async function request(path, body, token) {
    const response = await fetcher(projectUrl + path, {
      method: 'POST',
      headers: { apikey: publicKey, 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: JSON.stringify(body),
      keepalive: path.startsWith('/auth/v1/logout'),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      const error = new Error('Permintaan Supabase gagal (HTTP ' + response.status + ').');
      error.status = response.status;
      throw error;
    }
    return response.status === 204 ? null : response.json();
  }
  function remember(next) {
    if (!next?.user?.id || !next.access_token || !next.refresh_token) throw new Error('Sesi log masuk tidak sah.');
    storage.setItem(key, JSON.stringify(next));
    session = next;
    return next;
  }
  return {
    async login(email, password) {
      return remember(await request('/auth/v1/token?grant_type=password', { email, password }));
    },
    async reauthenticate(password) {
      const actor = session?.user;
      if (!actor?.email) throw new Error('Log masuk semula untuk sahkan akaun.');
      const next = await request('/auth/v1/token?grant_type=password', { email: actor.email, password });
      if (next?.user?.id !== actor.id || session?.user?.id !== actor.id || !storage.getItem(key)) {
        throw new Error('Akaun QIRA berubah. Log masuk semula.');
      }
      remember(next);
    },
    restore() {
      try { session = JSON.parse(storage.getItem(key)); } catch { clear(); }
      return session?.user?.id ? session : null;
    },
    async token() {
      if (!session || !storage.getItem(key)) throw new Error('Log masuk semula.');
      if (Number(session.expires_at) * 1000 > Date.now() + 60000) return session.access_token;
      const owner = session.user.id;
      const renew = async () => {
        const latest = JSON.parse(storage.getItem(key));
        if (latest?.user?.id !== owner) throw new Error('Log masuk semula.');
        if (Number(latest.expires_at) * 1000 > Date.now() + 60000) {
          session = latest;
          return latest.access_token;
        }
        const next = await request('/auth/v1/token?grant_type=refresh_token', { refresh_token: latest.refresh_token });
        if (JSON.parse(storage.getItem(key))?.user?.id !== owner || next?.user?.id !== owner) throw new Error('Sesi telah berubah.');
        return remember(next).access_token;
      };
      refresh ??= (globalThis.navigator?.locks ? navigator.locks.request(key, renew) : renew()).finally(() => { refresh = null; });
      return refresh;
    },
    logout() {
      const token = session?.access_token;
      clear();
      channel?.postMessage('logout');
      return token ? request('/auth/v1/logout?scope=local', {}, token).catch(() => {}) : Promise.resolve();
    },
    onLogout(listener) {
      channel?.addEventListener('message', event => { if (event.data === 'logout') { session = null; listener(); } });
      globalThis.addEventListener?.('storage', event => { if (event.key === key && !event.newValue) { session = null; listener(); } });
    },
  };
}
