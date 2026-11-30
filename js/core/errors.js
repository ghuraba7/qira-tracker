export class AppError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.details = details;
  }
}
export class ConflictError extends AppError {}
export class StorageError extends AppError {}
export class QuotaError extends StorageError {
  constructor() { super('QUOTA_EXCEEDED', 'Ruang simpanan pelayar penuh.'); }
}
export class ValidationError extends AppError {
  constructor(issues, message = 'Semak maklumat yang dimasukkan.') {
    super('VALIDATION', message);
    this.issues = issues;
  }
}
export class NotFoundError extends AppError {
  constructor(entity, id) { super('NOT_FOUND', entity + ' tidak dijumpai.', { id }); }
}
export class IntegrityError extends AppError {
  constructor(message, details) { super('INTEGRITY', message, details); }
}
export function mapStorageError(error) {
  if (error instanceof AppError) return error;
  if (error?.name === 'ConstraintError') return new ConflictError('UNIQUE_VIOLATION', 'Rekod unik sudah wujud.');
  if (error?.name === 'QuotaExceededError') return new QuotaError();
  const codes = {
    VersionError: ['VERSION_ERROR', 'Versi pangkalan data tidak serasi.'],
    InvalidStateError: ['DB_CLOSED', 'Sambungan pangkalan data ditutup.'],
    AbortError: ['ABORTED', 'Transaksi dibatalkan.'],
    SecurityError: ['SECURITY', 'Pelayar menyekat storan tempatan.'],
    ReadOnlyError: ['READ_ONLY', 'Transaksi ini hanya untuk bacaan.'],
  };
  return new StorageError(...(codes[error?.name] ?? ['UNKNOWN', 'Operasi pangkalan data gagal.']));
}
