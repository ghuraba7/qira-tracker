// Semua tarikh/masa perniagaan dalam Asia/Kuala_Lumpur, tanpa bergantung pada zon masa peranti.
// Cap masa disimpan dalam UTC (ISO, berakhir 'Z'); tarikh tempatan (YYYY-MM-DD) dikira dalam zon KL.
// LARANGAN: jangan guna new Date().toISOString().slice(0,10) untuk tarikh perniagaan (bug UTC V4).
import { TZ, KL_OFFSET_MIN } from './constants.js';
import { ValidationError, IntegrityError } from './errors.js';

let clock = () => Date.now();
export const setClock = (fn) => { clock = fn; };
export const resetClock = () => { clock = () => Date.now(); };
export const nowMs = () => clock();
export const nowUtcIso = () => new Date(clock()).toISOString();

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const pad = (n, w = 2) => String(n).padStart(w, '0');
const OFFSET_RE = /(Z|[+-]\d{2}:?\d{2})$/i;

function toMs(input) {
  if (input === undefined) return clock();
  if (typeof input === 'number' && Number.isFinite(input)) return input;
  if (input instanceof Date && !Number.isNaN(input.getTime())) return input.getTime();
  if (typeof input === 'string') {
    if (!OFFSET_RE.test(input)) throw new ValidationError([{ field: 'masa', msg: 'Cap masa mesti ada zon (Z atau +08:00); tanpa zon ia samar-samar.' }]);
    const ms = Date.parse(input);
    if (!Number.isNaN(ms)) return ms;
  }
  throw new ValidationError([{ field: 'masa', msg: 'Nilai masa tidak sah.' }]);
}

export function partsKL(input) {
  const p = {};
  for (const x of fmt.formatToParts(new Date(toMs(input)))) if (x.type !== 'literal') p[x.type] = x.value;
  return { year: +p.year, month: +p.month, day: +p.day, hour: +p.hour, minute: +p.minute, second: +p.second };
}
export function localDateOf(input) { const p = partsKL(input); return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`; }
export function timeKL(input) { const p = partsKL(input); return `${pad(p.hour)}:${pad(p.minute)}`; }
export const todayKL = () => localDateOf();
export const monthKL = () => localDateOf().slice(0, 7);
export function nowKL() { const iso = nowUtcIso(); return { iso, date: localDateOf(iso), time: timeKL(iso), month: localDateOf(iso).slice(0, 7) }; }

export function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
export const isValidMonth = (s) => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const isValidTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const monthOf = (date) => date.slice(0, 7);
const utcOf = (date) => { const [y, m, d] = date.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const dateOfUtc = (ms) => { const t = new Date(ms); return `${pad(t.getUTCFullYear(), 4)}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; };
export const addDays = (date, n) => dateOfUtc(utcOf(date) + n * 86400000);
export const weekdayOf = (date) => new Date(utcOf(date)).getUTCDay(); // 0 = Ahad ... 6 = Sabtu (sama seperti V4)
export const mondayOf = (date) => addDays(date, -((weekdayOf(date) + 6) % 7));
export const daysInMonth = (month) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${pad(Math.floor(t / 12), 4)}-${pad((t % 12) + 1)}`;
}
export const compareDates = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Tarikh+masa KL -> cap masa UTC. KL = UTC+8 tetap; disahkan semula dengan Intl (bukan andaian buta).
export function klToUtcIso(date, time = '00:00', seconds = 0) {
  if (!isValidDate(date) || !isValidTime(time)) throw new ValidationError([{ field: 'masa', msg: 'Tarikh atau masa tidak sah.' }]);
  const [h, mi] = time.split(':').map(Number);
  const ms = utcOf(date) + (h * 60 + mi) * 60000 + seconds * 1000 - KL_OFFSET_MIN * 60000;
  const p = partsKL(ms);
  if (`${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}` !== date || p.hour !== h || p.minute !== mi) {
    throw new IntegrityError('Penukaran masa KL ke UTC tidak konsisten dengan Intl.', { date, time });
  }
  return new Date(ms).toISOString();
}
// Format V4: 'YYYY-MM-DD HH:MM' (tanpa zon) -> dianggap waktu Malaysia (andaian migrasi dinyatakan).
export function legacyV4ToUtcIso(s) {
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/.exec(String(s));
  if (!m) throw new ValidationError([{ field: 'masa', msg: `Format masa V4 tidak dikenali: ${s}` }]);
  return klToUtcIso(m[1], m[2]);
}
const MN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
export const monthName = (month) => MN[Number(month.slice(5, 7)) - 1];
export function formatDateMY(date) { const [y, m, d] = date.split('-').map(Number); return `${d} ${MN[m - 1]} ${y}`; }
export const toUtcIso = (input) => new Date(toMs(input)).toISOString();
