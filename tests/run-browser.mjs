// Ujian IndexedDB dalam Chromium melalui HTTP atau origin ujian yang diisi oleh Playwright.
import { startServer } from '../tools/serve.mjs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const spec = process.env.PLAYWRIGHT_MODULE
  ? pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href
  : 'playwright';
const { chromium } = await import(spec);
const root = fileURLToPath(new URL('..', import.meta.url));
const fixture = process.argv.includes('--fixture');
const server = fixture ? null : await startServer({ root });
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
  const page = await browser.newPage();
  if (fixture) {
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
    await page.route('https://qira.test/**', async (route) => {
      const file = resolve(root, '.' + new URL(route.request().url()).pathname);
      if (!file.startsWith(resolve(root) + sep)) return route.abort();
      try {
        await route.fulfill({ path: file, contentType: mime[extname(file)] ?? 'application/octet-stream' });
      } catch {
        await route.fulfill({ status: 404, body: 'Fail tiada' });
      }
    });
  }
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const origin = fixture ? 'https://qira.test' : 'http://127.0.0.1:' + server.port;
  await page.goto(origin + '/tests/index.html');
  await page.waitForFunction(() => window.__done === true, null, { timeout: 60000 });
  const results = await page.evaluate(() => window.__results);
  for (const result of results) console.log(result.status.toUpperCase(), result.name, result.error ?? '');
  const count = (status) => results.filter((row) => row.status === status).length;
  console.log(`Chromium (${fixture ? 'fail tempatan melalui fixture HTTPS' : 'pelayan HTTP tempatan'}): ${results.length} ujian | lulus ${count('pass')} | gagal ${count('fail')} | dilangkau ${count('skip')}`);
  for (const error of errors) console.error(error);
  process.exitCode = Number(count('fail') > 0 || errors.length > 0);
} finally {
  await browser?.close();
  await server?.close();
}
