import { publicKey, projectUrl } from '../auth/config.js';

export function createCloud({ session, fetcher = fetch }) {
  return async (operation, input = {}) => {
    const token = await session.token();
    const response = await fetcher(projectUrl + '/rest/v1/rpc/' + operation, {
      method: 'POST',
      headers: { apikey: publicKey, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error('Sync gagal (HTTP ' + response.status + ').');
    return response.json();
  };
}

const order = value => {
  if (Array.isArray(value)) return value.map(order);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, order(value[key])]));
  return value;
};
const equal = (a, b) => JSON.stringify(order(a)) === JSON.stringify(order(b));
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function keyed(items) {
  const result = new Map(items.map(item => [typeof item === 'string' ? item : item?.id, item]));
  return !result.has(undefined) && result.size === items.length ? result : null;
}

function merge(base, local, remote) {
  if (equal(local, remote)) return local;
  if (equal(local, base)) return remote;
  if (equal(remote, base)) return local;
  if ([base, local, remote].every(Array.isArray)) {
    const maps = [base, local, remote].map(keyed);
    if (maps.every(Boolean)) {
      const ids = new Set(maps.flatMap(map => [...map.keys()]));
      return [...ids].map(id => merge(...maps.map(map => map.get(id)))).filter(value => value !== undefined);
    }
  }
  if ([base, local, remote].every(plain)) {
    const fields = new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)]);
    return Object.fromEntries([...fields].flatMap(field => {
      const value = merge(...[base, local, remote].map(object => Object.hasOwn(object, field) ? object[field] : undefined));
      return value === undefined ? [] : [[field, value]];
    }));
  }
  throw new Error('Perubahan bercanggah.');
}

export async function syncOnce({ readLocal, adopt, cloud, pull = (rpc) => rpc('qira_pull') }) {
  const local = await readLocal();
  const remote = await pull(cloud, local);
  if (!local.dirty) {
    if (remote.revision !== local.revision) await adopt(remote, local, true);
    return 'segerak';
  }
  if (equal(remote.value, local.value)) {
    await adopt(remote, local, false);
    return 'segerak';
  }
  let next = local.value;
  const changedRemotely = remote.revision !== local.revision;
  if (changedRemotely) {
    if (!local.base) return 'konflik';
    try { next = merge(local.base, local.value, remote.value); }
    catch { return 'konflik'; }
  }
  const result = await cloud('qira_push', { expected_revision: remote.revision, next_value: next });
  if (!result.ok) return 'konflik';
  await adopt({ ...result, value: next }, local, changedRemotely);
  return 'segerak';
}
