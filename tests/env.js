// Persekitaran ujian: baca fail data sama ada dari cakera (Node) atau fetch (pelayar).
export const isNode = typeof process !== 'undefined' && !!process.versions?.node && typeof document === 'undefined';
export async function readJson(rel) {
  if (isNode) {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(new URL(`../${rel}`, import.meta.url), 'utf8'));
  }
  const r = await fetch(`/${rel}`); if (!r.ok) throw new Error(`fetch ${rel}: ${r.status}`); return r.json();
}
export async function readText(rel) {
  if (isNode) { const { readFile } = await import('node:fs/promises'); return readFile(new URL(`../${rel}`, import.meta.url), 'utf8'); }
  const r = await fetch(`/${rel}`); return r.text();
}
