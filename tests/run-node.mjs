import { runAll } from './mini.js';
import { SHARED, NODE_ONLY } from './all.js';
for (const f of [...SHARED, ...NODE_ONLY]) await import(f);
const results = await runAll({ onResult: (r) => console.log(`${r.status.toUpperCase().padEnd(5)} ${r.name}${r.status === 'skip' ? `  [langkau: ${r.error}]` : ''}${r.status === 'fail' ? `\n      ${r.error}` : ''}`) });
const c = (s) => results.filter((r) => r.status === s).length;
console.log(`\nNode: ${results.length} ujian | lulus ${c('pass')} | gagal ${c('fail')} | dilangkau ${c('skip')} (perlu IndexedDB: jalankan npm run test:browser)`);
process.exit(c('fail') ? 1 : 0);
