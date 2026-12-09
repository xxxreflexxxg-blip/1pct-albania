import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE, readSession, type Session } from './session';
import { one } from './db';

export async function getSession(): Promise<Session | null> {
  const s = await readSession(cookies().get(COOKIE)?.value);
  if (!s) return null;
  // llogaria mund të jetë çaktivizuar ndërkohë
  const u = await one<{ active: boolean; role: Session['role'] }>('SELECT active, role FROM users WHERE id = $1', [s.uid]);
  if (!u || !u.active) return null;
  return { ...s, role: u.role };
}

export async function requireUser(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect('/admin/login');
  return s;
}

export async function requireOwner(): Promise<Session> {
  const s = await requireUser();
  if (s.role !== 'OWNER') redirect('/admin?err=owner');
  return s;
}
