const rounds = 600000;
const encode = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2,'0')).join('');
const decode = hex => Uint8Array.from(hex.match(/../g), pair => parseInt(pair,16));

async function derive(pin, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name:'PBKDF2', hash:'SHA-256', iterations:rounds, salt }, key, 256);
  return encode(new Uint8Array(bits));
}
export async function createPin(pin) {
  if (!/^\d{6}$/.test(pin)) throw new Error('PIN mesti 6 digit.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt:encode(salt), hash:await derive(pin,salt), attempts:0, until:0 };
}
export async function checkPin(pin, stored, now = Date.now()) {
  if (stored.until > now) return { ok:false, stored };
  const candidate = /^\d{6}$/.test(pin) ? await derive(pin,decode(stored.salt)) : '';
  const ok = candidate === stored.hash;
  const attempts = ok ? 0 : stored.attempts + 1;
  const delay = attempts < 5 ? 0 : Math.min(300000, 1000 * 2 ** Math.min(20, attempts - 4));
  return { ok, stored:{ ...stored, attempts, until: delay ? now + delay : 0 } };
}
