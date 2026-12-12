// Sesioni i klientit: cookie dhe çelës të ndarë nga paneli i stafit (një token klienti nuk vlen kurrë te /admin).
import 'server-only';
import { createHash } from 'crypto';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { one } from './db';

export const CUSTOMER_COOKIE = 'gg_customer';
const key = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET mungon');
  return new Uint8Array(createHash('sha256').update('customer-session:' + s).digest());
};

export type Customer = {
  id: number; email: string; name: string; status: string; email_verified_at: string | null; telegram_chat_id: string | null;
  telegram_username: string | null; delivery_method: string; lang: string; session_version: number; created_at: string; activated_at: string | null; last_login_at: string | null;
};

export async function setCustomerSession(c: { id: number; session_version: number }) {
  const t = await new SignJWT({ cid: c.id, sv: c.session_version, typ: 'customer' }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('30d').sign(key());
  (await cookies()).set(CUSTOMER_COOKIE, t, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30 });
}
export async function clearCustomerSession() { (await cookies()).delete(CUSTOMER_COOKIE); }

/** Klienti i kyçur (verifikuar në databazë: aktiv dhe me të njëjtin version sesioni) ose null. */
export async function getCustomer(): Promise<Customer | null> {
  const raw = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  if (!raw) return null;
  try {
    const { payload } = await jwtVerify(raw, key());
    if (payload.typ !== 'customer' || typeof payload.cid !== 'number') return null;
    const c = await one<Customer>(`SELECT id, email, name, status, email_verified_at, telegram_chat_id, telegram_username, delivery_method, lang, session_version,
      created_at, activated_at, last_login_at FROM customers WHERE id = $1`, [payload.cid]);
    if (!c || c.status !== 'ACTIVE' || c.session_version !== (payload.sv ?? -1)) return null;
    return c;
  } catch { return null; }
}
