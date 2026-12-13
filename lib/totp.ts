// Vërtetim me dy hapa (TOTP, RFC 6238) — funksionon me Google Authenticator, Authy, 1Password etj.
import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function newSecret() {
  const b = randomBytes(20); let bits = '', out = '';
  for (const x of b) bits += x.toString(2).padStart(8, '0');
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}
function decode(s: string) {
  let bits = '';
  for (const ch of s.replace(/=+$/, '').toUpperCase()) { const v = B32.indexOf(ch); if (v < 0) continue; bits += v.toString(2).padStart(5, '0'); }
  const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}
export function codeAt(secret: string, step: number) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000)).padStart(6, '0');
}
export function verifyTotp(secret: string, code: string, now = Date.now()) {
  const c = (code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return false;
  const step = Math.floor(now / 30000);
  return [-1, 0, 1].some((d) => { const e = Buffer.from(codeAt(secret, step + d)); return timingSafeEqual(e, Buffer.from(c)); });
}
export const otpauthUrl = (secret: string, label: string) =>
  `otpauth://totp/${encodeURIComponent('1% Albania:' + label)}?secret=${secret}&issuer=${encodeURIComponent('1% Albania')}&algorithm=SHA1&digits=6&period=30`;
