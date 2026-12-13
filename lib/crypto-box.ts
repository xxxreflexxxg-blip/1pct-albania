// Enkriptim AES-256-GCM për të dhëna të ndjeshme (adresa pagese, sekret 2FA, dokumente identiteti).
import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

function key() {
  const k = process.env.DATA_ENCRYPTION_KEY;
  if (k) { const b = Buffer.from(k, 'base64'); if (b.length === 32) return b; }
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error('SESSION_SECRET mungon');
  return createHash('sha256').update('data-box:' + s).digest();
}
export function seal(plain: string | Buffer) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(typeof plain === 'string' ? Buffer.from(plain) : plain), c.final()]);
  return 'v1.' + Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}
export function openBuf(box: string) {
  const raw = Buffer.from(box.replace(/^v1\./, ''), 'base64');
  const d = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]);
}
export const open = (box: string) => openBuf(box).toString();
/** Hash i njëanshëm (p.sh. IP) që lejon krahasim pa ruajtur vlerën. */
export function hashId(v: string) {
  return createHash('sha256').update('id:' + (process.env.SESSION_SECRET || '') + ':' + v).digest('hex').slice(0, 32);
}
