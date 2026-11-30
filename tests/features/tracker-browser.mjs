import { pathToFileURL } from 'node:url';
import { resolve, extname } from 'node:path';
import assert from 'node:assert/strict';

const spec = process.env.PLAYWRIGHT_MODULE ? pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href : 'playwright';
const { chromium } = await import(spec);
const root = resolve(import.meta.dirname, '../..');
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
try {
  let cloud = { revision: 0, value: null };
  const owner = '00000000-0000-4000-8000-000000000005';
  const registerCloud = async target => {
    await target.route('https://ubtyyugmnzkqmnkcxwlt.supabase.co/**', async route => {
      const url = new URL(route.request().url());
      let json;
      if (url.pathname === '/auth/v1/token') {
        json = { user: { id: owner }, access_token: 'demo', refresh_token: 'demo-refresh', expires_at: 2000000000 };
      } else if (url.pathname.endsWith('/qira_pull')) json = cloud;
      else if (url.pathname.endsWith('/qira_push')) {
        const body = route.request().postDataJSON();
        if (body.expected_revision !== cloud.revision) json = { ok: false };
        else {
          cloud = { revision: cloud.revision + 1, value: body.next_value };
          json = { ok: true, revision: cloud.revision };
        }
      } else json = {};
      await route.fulfill({ json });
    });
  };
  const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 390, height: 844 } });
  await registerCloud(page);
  page.setDefaultTimeout(6000);
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
  await page.route('https://qira.test/**', async route => {
    const url = new URL(route.request().url());
    const file = resolve(root, '.' + url.pathname);
    const type = { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript' }[extname(file)];
    await route.fulfill({ path: file, contentType: type });
  });
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  const go = label => page.locator('#nav').getByRole('button', { name: label, exact: true }).click();
  const saved = () => page.locator('#st').getByText('✓ Disimpan pada peranti ini').waitFor({ timeout: 4000 });
  await page.goto('https://qira.test/index.html');
  await page.locator('#owner-email').fill('owner@example.test');
  await page.locator('#owner-password').fill('test-password');
  await page.getByRole('button', { name: 'Log masuk', exact: true }).click();
  await page.locator('#st').getByText('Sedia', { exact: false }).waitFor({timeout:6000});
  for (const name of ['Pelajar','Rekod','Yuran',"Uzur Syar'ie",'Bacaan','Jadual']) await go(name);
  await go('Pelajar');
  await page.locator('#n').fill('Pelajar Ujian');
  await page.locator('#ph').fill('0123456789');
  await page.getByRole('button', { name: /^Daftar untuk/ }).click();
  await saved();
  await page.reload();
  await go('Pelajar');
  await page.getByText('Pelajar Ujian').first().waitFor({timeout:4000});
  await go('Yuran');
  await page.locator('#v input[type=month]').fill('2026-12');
  await page.getByRole('button', { name: 'Tandakan dah bayar' }).click({timeout:4000});
  await saved();
  assert.match(await page.locator('#sdw').getAttribute('href'), /^https:\/\/wa\.me\/60123456789\?text=/);
  await page.locator('#sd').getByRole('button', { name: 'Tutup', exact: true }).click();
  const receipt = page.waitForEvent('download').catch(async error => {
    throw new Error([error.message, ...(errors), await page.locator('#st').textContent()].join('\n'));
  });
  await page.getByRole('button', { name: 'Resit', exact: true }).click();
  assert.match((await receipt).suggestedFilename(), /\.pdf$/i);
  await page.getByRole('button', { name: 'Batal', exact: true }).click();
  await saved();
  await go('Bacaan');
  await page.locator('#v').getByText('Pelajar Ujian').click();
  await page.locator('.cl').filter({ hasText: 'Al-Fatihah' }).first().click();
  await page.locator('.ay').nth(1).click();
  await page.locator('#nt2').fill('Nota sintetik');
  await saved();
  await go("Uzur Syar'ie");
  await page.getByRole('button', { name: '+ Tambah kisah' }).click();
  await page.locator('#uzi').fill('Topik sintetik');
  await page.locator('#uz').getByRole('button', { name: 'Simpan', exact: true }).click();
  await page.getByRole('button', { name: 'Tandakan dah diajar' }).click();
  await saved();
  await page.getByRole('button', { name: 'Alat dan tetapan' }).click();
  await page.locator('#class-holiday-date').fill('2026-12-02');
  await page.locator('#class-holiday-reason').fill('Cuti sintetik');
  await page.getByRole('button', { name: 'Tambah cuti' }).click();
  await saved();
  await page.locator('#tl').getByRole('button', { name: 'Tutup', exact: true }).click();
  await go('Jadual');
  await page.getByRole('button', { name: 'Minggu 2', exact: true }).click();
  await page.getByRole('button', { name: 'Tak hadir', exact: true }).click();
  await page.locator('#gnd').fill('2026-12-08');
  await page.getByRole('button', { name: 'Simpan kelas ganti' }).click();
  await saved();
  await go('Pelajar');
  await page.locator('#v button[onclick="vmv(1)"]').click();
  await page.getByRole('button', { name: 'Salin senarai bulan lepas' }).click();
  await saved();
  await page.getByRole('button', { name: 'Buang', exact: true }).click();
  await page.getByRole('button', { name: 'Arkibkan (berhenti)', exact: true }).click();
  await saved();
  await page.getByRole('button', { name: 'Alat dan tetapan' }).click();
  await page.getByRole('button', { name: 'Pulihkan', exact: true }).click();
  await saved();
  const records = await page.evaluate(async ownerId => {
    const { createAppDb } = await import('/js/db/index.js');
    const db = await createAppDb({ name: 'qira-v5-owner-' + ownerId });
    try {
      const counts = await db.counts();
      const rows = await db.payments.listByMonth('2026-12');
      return { counts, amounts: rows.map(row => row.amount_sen).sort((a,b) => a - b) };
    } finally { db.close(); }
  }, owner);
  assert.equal(records.counts.students, 1);
  assert.equal(records.counts.registrations, 2);
  assert.equal(records.counts.attendance, 2);
  for (const table of ['makeups', 'reading_events', 'daily_notes', 'holidays', 'uzur_topics', 'uzur_progress']) {
    assert.equal(records.counts[table], 1, table);
  }
  assert.deepEqual(records.amounts, [-10000, 10000]);
  assert.ok(records.counts.sync_outbox >= 4);
  assert.deepEqual(errors, []);
  await page.locator('#sync-status').getByText('Sync selesai').waitFor();
  const second = await browser.newPage();
  await registerCloud(second);
  await second.route('https://qira.test/**', async route => {
    const file = resolve(root, '.' + new URL(route.request().url()).pathname);
    await route.fulfill({ path: file, contentType: { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript' }[extname(file)] });
  });
  await second.route('https://fonts.googleapis.com/**', route => route.abort());
  await second.goto('https://qira.test/index.html');
  await second.locator('#owner-email').fill('owner@example.test');
  await second.locator('#owner-password').fill('test-password');
  await second.getByRole('button', { name: 'Log masuk', exact: true }).click();
  await second.locator('#sync-status').getByText('Sync selesai').waitFor();
  const remoteRows = await second.evaluate(async ownerId => {
    const { createAppDb } = await import('/js/db/index.js');
    const db = await createAppDb({ name: 'qira-v5-owner-' + ownerId });
    try { return await db.payments.listByMonth('2026-12'); }
    finally { db.close(); }
  }, owner);
  assert.deepEqual(remoteRows.map(row => row.amount_sen).sort((a,b) => a-b), [-10000, 10000]);
  await second.getByRole('button', { name: 'Log keluar', exact: true }).click();
  await second.getByRole('button', { name: 'Log masuk', exact: true }).waitFor();
  assert.equal(await second.locator('#nav button').count(), 0);
  console.log('LULUS: enam tab, daftar dan muat semula, resit, bayaran RM100 dan pembatalan, bacaan, nota, cuti, Uzur, kelas ganti, salin bulan, arkib dan pulih.');
} finally {
  await browser.close();
}

