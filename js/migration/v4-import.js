import { isValidDate, isValidMonth, isValidTime } from '../core/time-kl.js';

const MAX_BYTES = 10 * 1024 * 1024;
const record = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => Object.hasOwn(o, k);
const canonical = (v) => {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (record(v)) return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  return JSON.stringify(v);
};

async function checksum(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(value)));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

export async function inspectV4(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_BYTES) {
    throw new Error('Gunakan fail JSON sehingga 10 MB.');
  }
  let data;
  try { data = JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch { throw new Error('Fail ini bukan JSON yang sah.'); }
  if (!record(data) || data.versi !== 'V4' || !isValidDate(data.tarikh) ||
      !record(data.S) || !Array.isArray(data.S.students) || !record(data.att)) {
    throw new Error('Gunakan Sandaran penuh (JSON) daripada Tracker V4.');
  }
  const source = data.S;
  const issues = new Set();
  const counts = { pelajar: source.students.length, pendaftaran: 0, kehadiran: 0, bayaran: 0,
    masaBayaran: 0, kelasGanti: 0, kemajuanUzur: 0, cutiKelas: 0, topikUzur: 0 };
  const ids = new Set();
  const settings = [];
  const holidays = [];
  const topics = [];
  const collection = (o, field, predicate, empty) => {
    if (!own(o, field)) return empty;
    if (predicate(o[field])) return o[field];
    issues.add('Format koleksi ' + field + ' tidak sah.');
    return empty;
  };
  for (const student of source.students) {
    if (!record(student) || typeof student.id !== 'string' || !student.id || typeof student.name !== 'string' || !student.name.trim()) {
      issues.add('Ada rekod pelajar yang tidak sah.');
      continue;
    }
    if (ids.has(student.id)) issues.add('Ada ID pelajar berganda.');
    ids.add(student.id);
    for (const [month, slots] of Object.entries(collection(student, 'reg', record, {}))) {
      counts.pendaftaran++;
      if (!isValidMonth(month) || !Array.isArray(slots)) issues.add('Ada pendaftaran dengan bulan atau sesi tidak sah.');
    }
  }
  const unknownStudent = (id) => { if (!ids.has(id)) issues.add('Ada rekod yang merujuk kepada pelajar yang tiada.'); };
  for (const [month, dates] of Object.entries(data.att)) {
    if (!isValidMonth(month) || !record(dates)) {
      issues.add('Koleksi kehadiran bulanan tidak sah.');
      continue;
    }
    for (const [date, entries] of Object.entries(dates)) {
      if (!isValidDate(date) || !date.startsWith(month) || !record(entries)) {
        issues.add('Tarikh atau koleksi kehadiran harian tidak sah.');
        continue;
      }
      for (const [id, time] of Object.entries(entries)) {
        counts.kehadiran++;
        unknownStudent(id);
        if (!isValidTime(time)) issues.add('Ada masa kehadiran tidak sah.');
      }
    }
  }
  for (const [month, paid] of Object.entries(collection(source, 'paid', record, {}))) {
    if (!isValidMonth(month) || !Array.isArray(paid)) {
      issues.add('Koleksi bayaran bulanan tidak sah.');
      continue;
    }
    if (new Set(paid).size !== paid.length) issues.add('Ada bayaran berganda dalam bulan yang sama.');
    for (const id of paid) { counts.bayaran++; unknownStudent(id); }
  }
  for (const key of Object.keys(collection(source, 'paidAt', record, {}))) {
    counts.masaBayaran++;
    const [month, id, extra] = key.split('|');
    if (!isValidMonth(month) || !id || extra !== undefined) issues.add('Ada kunci masa bayaran tidak sah.');
    else unknownStudent(id);
  }
  for (const makeup of collection(source, 'mk', Array.isArray, [])) {
    counts.kelasGanti++;
    if (!record(makeup) || !isValidDate(makeup.orig)) issues.add('Ada rekod kelas ganti tidak sah.');
    else unknownStudent(makeup.sid);
  }
  for (const [id, progress] of Object.entries(collection(source, 'uzc', record, {}))) {
    if (!record(progress)) issues.add('Format kemajuan uzur tidak sah.');
    else if (Object.keys(progress).length) {
      counts.kemajuanUzur += Object.keys(progress).length;
      unknownStudent(id);
    }
  }
  for (const [date, label] of Object.entries(collection(source, 'hol', record, {}))) {
    counts.cutiKelas++;
    if (!isValidDate(date) || typeof label !== 'string' || !label.trim() || [...label.trim()].length > 100) {
      issues.add('Ada tarikh atau nama cuti kelas tidak sah.');
    } else holidays.push({ local_date: date, name: label.trim(), scope: 'class' });
  }
  const kinds = new Map([['Kisah Al-Quran', 'kisah_quran'], ['Sirah', 'sirah'], ['Ilmu', 'ilmu']]);
  const topicIds = new Set();
  for (const topic of collection(source, 'uz', Array.isArray, [])) {
    counts.topikUzur++;
    if (!record(topic) || typeof topic.id !== 'string' || !topic.id || topicIds.has(topic.id) || typeof topic.t !== 'string' ||
        !topic.t.trim() || [...topic.t.trim()].length > 120 || !kinds.has(topic.k)) {
      issues.add('Ada topik uzur tidak sah atau berganda.');
    } else {
      topicIds.add(topic.id);
      topics.push({ legacy_id: topic.id, title: topic.t.trim(), kind: kinds.get(topic.k), sort: topics.length + 1 });
    }
  }
  if (own(source, 'notify') && typeof source.notify !== 'boolean') issues.add('Tetapan notifikasi tidak sah.');
  else settings.push({ key: 'notify', value: source.notify !== false });

  if (counts.pelajar || counts.pendaftaran || counts.kehadiran || counts.bayaran || counts.masaBayaran ||
      counts.kelasGanti || counts.kemajuanUzur) issues.add('Sandaran mengandungi rekod pelajar atau rekod berkaitan. Semakan migrasi berasingan diperlukan.');
  const status = issues.size ? 'perlu_semakan' : 'lulus';
  const staging = { settings, holidays: holidays.sort((a, b) => a.local_date.localeCompare(b.local_date)), uzur_topics: topics };
  const fingerprints = {};
  for (const [key, value] of Object.entries(staging)) fingerprints[key] = await checksum(value);
  return {
    format: 'qira-v4-dry-run', version: 1, status, tarikhSandaran: data.tarikh,
    counts, issues: [...issues], calon: Object.fromEntries(Object.entries(staging).map(([key, value]) => [key, value.length])),
    checksums: { ...fingerprints, staging: await checksum(staging) },
    masaKehadiran: 'Eksport V4 merangkumi bulan semasa dan bulan dalam pendaftaran pelajar. Semakan terhad kepada kandungan fail.',
    pinV4Dikecualikan: !!source.pinh, yuranBulananSen: 10000,
    staging: status === 'lulus' ? staging : null,
  };
}

