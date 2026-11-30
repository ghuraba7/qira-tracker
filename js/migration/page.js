import { inspectV4 } from './v4-import.js';

const file = document.querySelector('#backup');
const result = document.querySelector('#result');
const download = document.querySelector('#download');
let latest;
let selection = 0;

file.addEventListener('change', async () => {
  const current = ++selection;
  latest = null;
  download.disabled = true;
  const selected = file.files[0];
  result.textContent = 'Membaca sandaran…';
  try {
    if (!selected || selected.size > 10 * 1024 * 1024) throw new Error('Pilih fail JSON sehingga 10 MB.');
    const report = await inspectV4(await selected.text());
    if (current !== selection) return;
    const { staging, ...summary } = report;
    latest = summary;
    result.textContent = [
      report.status === 'lulus' ? 'Lulus. Sandaran tidak mengandungi rekod pelajar.' : 'Perlu semakan. Tiada data dipindahkan.',
      ...Object.entries(report.counts).map(([key, value]) => key + ': ' + value),
      ...report.issues,
      report.masaKehadiran,
    ].join('\n');
    download.disabled = false;
  } catch (error) {
    if (current === selection) result.textContent = error.message;
  }
});

download.addEventListener('click', () => {
  if (!latest) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(latest, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Laporan-QIRA-Fasa-3.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
