import { sha1, toHex } from './sha1.js';

// Ruang nama kekal untuk pemasangan V5 yang baharu.
export const APP_NAMESPACE = '46c6a6db-f745-4d15-9e92-01eb80aeab12';
export const isUuid = (value) => typeof value === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
export const newId = () => globalThis.crypto.randomUUID();
export function uuidV5(name, namespace = APP_NAMESPACE) {
  if (!isUuid(namespace)) throw new TypeError('Ruang nama UUID tidak sah.');
  const prefix = Uint8Array.from(namespace.match(/[\da-f]{2}/gi), (byte) => parseInt(byte, 16));
  const nameBytes = new TextEncoder().encode(name);
  const input = new Uint8Array(16 + nameBytes.length);
  input.set(prefix);
  input.set(nameBytes, 16);
  const bytes = sha1(input).slice(0, 16);
  bytes[6] = (bytes[6] & 15) | 80;
  bytes[8] = (bytes[8] & 63) | 128;
  return toHex(bytes).replace(/^(........)(....)(....)(....)/, '$1-$2-$3-$4-');
}
export const det = {
  attendance: (student, date, session) => uuidV5(`att:${student}:${date}:${session}`),
  registration: (student, month) => uuidV5(`reg:${student}:${month}`),
  payment: (student, month, sequence) => uuidV5(`pay:${student}:${month}:${sequence}`),
  voidOf: (payment) => uuidV5(`void:${payment}`),
  makeup: (student, date, session) => uuidV5(`makeup:${student}:${date}:${session}`),
  holiday: (date) => uuidV5(`holiday:${date}`),
  note: (student, date) => uuidV5(`note:${student}:${date}`),
  uzurProgress: (student, topic) => uuidV5(`uzur:${student}:${topic}`),
};
export const receiptNo = (month, sequence, id) => `RY${month.replace('-', '')}-${sequence}-${id.slice(0, 6).toUpperCase()}`;
