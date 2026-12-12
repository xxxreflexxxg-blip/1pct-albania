// Pjesa e sesionit që punon edhe në middleware (edge): vetëm JWT.
import { SignJWT, jwtVerify } from 'jose';

export type Session = { uid: number; role: 'OWNER' | 'SUPPORT'; name: string; email: string; sv?: number };
export const COOKIE = 'gg_session';

function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET duhet të ketë të paktën 32 karaktere');
  return new TextEncoder().encode(s);
}

export async function signSession(s: Session) {
  return new SignJWT(s as any).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('7d').sign(key());
}

export async function readSession(token?: string | null): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return payload as unknown as Session;
  } catch {
    return null;
  }
}
