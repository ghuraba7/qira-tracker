import { isUuid } from '../core/ids.js';
import { isValidDate, isValidTime } from '../core/time-kl.js';
import { validateRow } from '../core/validate.js';

const FORMAT = 'qira-tracker-v5';
export const MAX_BACKUP = 10 * 1024 * 1024;
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const ordered = value => Array.isArray(value) ? value.map(ordered) : plain(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const canonical = value => JSON.stringify(ordered(value));
const equal = (a, b) => canonical(a) === canonical(b);

async function sha(value) {
  const bytes = new TextEncoder().encode(canonical(value));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function assertData(value) {
  if (!plain(value) || !plain(value.state) || !Array.isArray(value.state.students) ||
      !plain(value.state.paid) || !plain(value.attendance) || !Array.isArray(value.ledger)) {
    throw new Error('Struktur sandaran QIRA tidak sah.');
  }
  const allowed = new Set(['students','paid','paidAt','fee','notify','hol','uz','uzc','mk','v5Readings']);
  if (Object.keys(value.state).some(key => !allowed.has(key))) throw new Error('Medan sandaran tidak dikenali.');
  function checkFields(item) {
    if (typeof item === 'string' && /[<>]/.test(item)) throw new Error('Sandaran mengandungi aksara HTML.');
    if (item && typeof item === 'object') for (const [key, entry] of Object.entries(item)) {
      if (['__proto__','constructor','prototype'].includes(key) || /[<>'"`]/.test(key)) throw new Error('Kunci sandaran tidak sah.');
      checkFields(entry);
    }
  }
  checkFields(value);
  const ids = value.state.students.map(student => student?.id);
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  if (ids.some(id => typeof id !== 'string' || !uuid.test(id)) || new Set(ids).size !== ids.length) {
    throw new Error('ID pelajar tidak sah atau berganda.');
  }
  for (const item of [...(value.state.uz ?? []), ...(value.state.mk ?? [])]) {
    if (!isUuid(item?.id) || (item.sid !== undefined && !isUuid(item.sid))) throw new Error('ID rekod tidak sah.');
  }
  for (const dates of Object.values(value.attendance)) {
    if (!plain(dates)) throw new Error('Kehadiran tidak sah.');
    for (const [date, entries] of Object.entries(dates)) {
      if (!isValidDate(date) || !plain(entries) || Object.entries(entries).some(([id,time]) => !isUuid(id) || !isValidTime(time))) {
        throw new Error('Kehadiran tidak sah.');
      }
    }
  }
  for (const row of value.ledger) validateRow('payments', row);
}
const collections = ['state', 'attendance', 'ledger'];
export async function createBackup(data, { exportedAt, ownerId } = {}) {
  assertData(data);
  const counts = { students: data.state.students.length, months: Object.keys(data.attendance).length, ledger: data.ledger.length };
  const checksums = Object.fromEntries(await Promise.all(collections.map(async key => [key, await sha(data[key])])));
  const body = { format: FORMAT, schema_version: 1, app_version: '0.6.0', exported_at: exportedAt, owner_id: ownerId, counts, checksums, data };
  return { ...body, checksum: await sha(body) };
}
export async function readBackup(text, ownerId) {
  if (new TextEncoder().encode(text).length > MAX_BACKUP) throw new Error('Fail melebihi had 10 MB.');
  let parsed;
  try { parsed = JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch { throw new Error('Fail JSON tidak sah.'); }
  if (!plain(parsed) || parsed.format !== FORMAT || parsed.schema_version !== 1) throw new Error('Format atau versi sandaran tidak disokong.');
  if (parsed.owner_id !== ownerId) throw new Error('Sandaran ini daripada akaun QIRA lain.');
  const { checksum, ...body } = parsed;
  if (await sha(body) !== checksum) throw new Error('Checksum sandaran tidak sepadan.');
  assertData(body.data);
  for (const key of collections) if (await sha(body.data[key]) !== body.checksums?.[key]) throw new Error('Checksum koleksi tidak sepadan.');
  return body;
}

export function mergeBackup(current, backup) {
  if (!current) return structuredClone(backup);
  function merge(a, b, path) {
    if (a === undefined || equal(a, b)) return b;
    if (b === undefined) return a;
    if (plain(a) && plain(b)) {
      return Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(key => [
        key, merge(Object.hasOwn(a,key) ? a[key] : undefined, Object.hasOwn(b,key) ? b[key] : undefined, [...path,key]),
      ]));
    }
    if (Array.isArray(a) && Array.isArray(b) && ['students','ledger','mk','uz','v5Readings'].includes(path.at(-1))) {
      const rows = new Map(a.map(row => [row.id, row]));
      for (const row of b) {
        if (rows.has(row.id) && !equal(rows.get(row.id), row)) throw new Error('Rekod ' + path.at(-1) + ' bercanggah.');
        rows.set(row.id, row);
      }
      return [...rows.values()];
    }
    throw new Error('Data bercanggah pada ' + path.join('.') + '.');
  }
  return merge(current, backup, []);
}

export function replaceBackup(current, backup) {
  const next = structuredClone(backup);
  const history = new Map((current?.ledger ?? []).map(row => [row.id, row]));
  for (const row of next.ledger) {
    if (history.has(row.id) && !equal(history.get(row.id), row)) throw new Error('Rekod lejar bercanggah.');
    history.set(row.id, row);
  }
  next.ledger = [...history.values()];
  next.state.paid = {};
  next.state.paidAt = {};
  const students = new Set(next.state.students.map(student => student.id));
  const voided = new Set(next.ledger.filter(row => row.type === 'batal').map(row => row.void_of));
  for (const row of next.ledger) {
    if (row.type !== 'bayar' || voided.has(row.id) || !students.has(row.student_id)) continue;
    const month = next.state.paid[row.month] ??= [];
    if (month.includes(row.student_id)) throw new Error('Lebih daripada satu bayaran aktif bagi pelajar dan bulan yang sama.');
    month.push(row.student_id);
    next.state.paidAt[row.month + '|' + row.student_id] = row.paid_local_date + ' ' + row.paid_local_time;
  }
  return next;
}
