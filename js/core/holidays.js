// Pemuat dan pengindeks data cuti Malaysia daripada FAIL DATA (data/holidays-my.json).
// Kemas kini tahunan = ubah fail JSON sahaja; kod ini tidak perlu disentuh.
import { isValidDate, addDays, weekdayOf } from './time-kl.js';
import { ValidationError } from './errors.js';

export function validateHolidayData(data) {
  const issues = [];
  const bad = (field, msg) => issues.push({ field, msg });
  if (!data || typeof data !== 'object') { bad('root', 'Data cuti mesti objek'); throw new ValidationError(issues); }
  if (data.schema !== 1) bad('schema', 'schema mesti 1');
  if (!data.tahun || typeof data.tahun !== 'object') bad('tahun', 'Blok tahun diperlukan');
  const srcIds = new Set(Object.keys(data.sumber || {}));
  for (const [year, y] of Object.entries(data.tahun || {})) {
    if (!/^\d{4}$/.test(year)) bad(`tahun.${year}`, 'Kunci tahun mesti 4 digit');
    if (!y.pengesahan || !['rasmi', 'separa', 'belum_disahkan'].includes(y.pengesahan.status)) bad(`tahun.${year}.pengesahan`, 'status: rasmi | separa | belum_disahkan');
    const seen = new Set();
    for (const [i, h] of (y.awam || []).entries()) {
      if (!isValidDate(h.date) || !h.date.startsWith(year)) bad(`tahun.${year}.awam[${i}]`, `Tarikh tidak sah atau bukan tahun ${year}: ${h.date}`);
      if (!h.name || typeof h.name !== 'string') bad(`tahun.${year}.awam[${i}]`, 'Nama diperlukan');
      if (seen.has(h.date)) bad(`tahun.${year}.awam[${i}]`, `Tarikh pendua: ${h.date}`);
      seen.add(h.date);
      for (const s of h.sumber || []) if (!srcIds.has(s)) bad(`tahun.${year}.awam[${i}]`, `Sumber tidak dikenali: ${s}`);
    }
    for (const [i, s] of (y.sekolah || []).entries()) {
      if (!isValidDate(s.dari) || !isValidDate(s.hingga) || s.hingga < s.dari) bad(`tahun.${year}.sekolah[${i}]`, 'Julat tarikh tidak sah');
      if (!s.name) bad(`tahun.${year}.sekolah[${i}]`, 'Nama diperlukan');
    }
  }
  if (issues.length) throw new ValidationError(issues, 'Fail data cuti tidak sah.');
  return data;
}

export function buildHolidayIndex(data) {
  validateHolidayData(data);
  const weekly = new Set(data.cuti_ganti?.hari_rehat_mingguan ?? [0]);
  const pub = new Map(); const school = [];
  const add = (d, e) => { if (!pub.has(d)) pub.set(d, []); pub.get(d).push(e); };
  const all = [];
  for (const [year, y] of Object.entries(data.tahun)) {
    for (const h of y.awam || []) { add(h.date, { name: h.name, kind: 'awam' }); all.push(h.date); }
    for (const s of y.sekolah || []) school.push(s);
  }
  // Cuti ganti: jika cuti awam jatuh pada hari rehat mingguan -> hari berikutnya yang bukan cuti dan bukan hari rehat.
  for (const d of [...all].sort()) {
    if (!weekly.has(weekdayOf(d))) continue;
    let r = addDays(d, 1);
    while (pub.has(r) || weekly.has(weekdayOf(r))) r = addDays(r, 1);
    const orig = pub.get(d)[0].name;
    add(r, { name: `Cuti ganti: ${orig}`, kind: 'ganti', ganti_untuk: d });
  }
  return {
    publicOn: (date) => (pub.get(date) || []).slice(),
    isPublicHoliday: (date) => pub.has(date),
    schoolOn: (date) => school.filter((s) => date >= s.dari && date <= s.hingga).map((s) => s.name),
    years: () => Object.keys(data.tahun),
    verification: (year) => data.tahun[year]?.pengesahan ?? null,
    listPublic: (year) => [...pub.entries()].filter(([d]) => d.startsWith(year)).sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([d, es]) => es.map((e) => ({ date: d, ...e }))),
  };
}
export async function loadHolidayData(url = new URL('../../data/holidays-my.json', import.meta.url)) {
  const res = await fetch(url);
  if (!res.ok) throw new ValidationError([{ field: 'fetch', msg: `Gagal memuat data cuti (${res.status})` }]);
  return validateHolidayData(await res.json());
}
