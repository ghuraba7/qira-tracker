const privateField = /^(name|phone|email|password|token|authorization|apikey|api_key|secret|pin|note|text|payload)$/i;
function redact(value, seen = new WeakSet()) {
  if (!value || typeof value !== 'object') return value;
  if (seen.has(value)) return '[dibuang]';
  seen.add(value);
  if (Array.isArray(value)) return value.map((item) => redact(item, seen));
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, privateField.test(key) ? '[dibuang]' : redact(item, seen)]));
}
export function createLogger({ capacity = 100, sink } = {}) {
  const rows = [];
  function write(level, message, ctx) {
    const error = message instanceof Error ? message : null;
    const row = { level, at: new Date().toISOString(), message: error?.message ?? String(message), ctx: redact({ ...ctx, ...(error && { code: error.code ?? error.name }) }) };
    rows.push(row);
    if (rows.length > capacity) rows.shift();
    try { sink?.(row); } catch { /* Penyimpanan log tidak menjejaskan operasi utama. */ }
  }
  return {
    info: (message, ctx) => write('info', message, ctx),
    warn: (message, ctx) => write('warn', message, ctx),
    error: (message, ctx) => write('error', message, ctx),
    entries: () => rows.slice(),
  };
}
