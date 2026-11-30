import { test, assert } from '../mini.js';
import { mapStorageError, AppError, ConflictError, QuotaError, StorageError, ValidationError, NotFoundError } from '../../js/core/errors.js';
import { createLogger } from '../../js/core/logger.js';

test('Ralat: pemetaan DOMException IndexedDB', () => {
  const m = (name) => mapStorageError(new DOMException('x', name));
  assert.ok(m('ConstraintError') instanceof ConflictError); assert.eq(m('ConstraintError').code, 'UNIQUE_VIOLATION');
  assert.ok(m('QuotaExceededError') instanceof QuotaError); assert.eq(m('QuotaExceededError').code, 'QUOTA_EXCEEDED');
  assert.eq(m('VersionError').code, 'VERSION_ERROR'); assert.eq(m('InvalidStateError').code, 'DB_CLOSED');
  assert.eq(m('AbortError').code, 'ABORTED'); assert.eq(m('SecurityError').code, 'SECURITY'); assert.eq(m('Lain').code, 'UNKNOWN');
  assert.ok(m('Lain') instanceof StorageError);
});
test('Ralat: AppError dikembalikan sama; mesej pengguna dalam BM', () => {
  const e = new NotFoundError('Pelajar', 'id1'); assert.eq(mapStorageError(e), e);
  assert.ok(e instanceof AppError && /tidak dijumpai/.test(e.message));
  const v = new ValidationError([{ field: 'a', msg: 'b' }]); assert.eq(v.code, 'VALIDATION'); assert.eq(v.issues.length, 1);
  assert.eq(JSON.parse(JSON.stringify(v)).code, 'VALIDATION');
});
test('Logger: medan peribadi dibuang, kapasiti dihormati, ralat dilog', () => {
  const sink = []; const log = createLogger({ capacity: 3, sink: (e) => sink.push(e) });
  log.info('a', { name: 'Ali', phone: '0123', nested: { password: 'x', ok: 1 } });
  const e = log.entries()[0]; assert.eq(e.ctx.name, '[dibuang]'); assert.eq(e.ctx.phone, '[dibuang]'); assert.eq(e.ctx.nested.password, '[dibuang]'); assert.eq(e.ctx.nested.ok, 1);
  for (let i = 0; i < 5; i++) log.warn(`w${i}`); assert.eq(log.entries().length, 3); assert.eq(sink.length, 6);
  log.error(new ConflictError('X', 'gagal')); assert.eq(log.entries().at(-1).ctx.code, 'X');
});
test('Logger: sink yang rosak tidak menjatuhkan aplikasi', () => {
  const log = createLogger({ sink: () => { throw new Error('rosak'); } }); log.error('masih jalan'); assert.eq(log.entries().length, 1);
});
