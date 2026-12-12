'use server';
import bcrypt from 'bcryptjs';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { one, q } from '@/lib/db';
import { COOKIE, signSession } from '@/lib/session';

export async function login(fd: FormData) {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const password = String(fd.get('password') || '');
  const ip = (headers().get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  // Mbrojtje: pas 5 përpjekjesh të gabuara për një email (ose 15 nga e njëjta IP) në 15 min → bllokim
  const fails = await one<{ e: number; i: number }>(
    `SELECT count(*) FILTER (WHERE email = $1)::int AS e, count(*) FILTER (WHERE ip = $2)::int AS i
     FROM login_attempts WHERE NOT ok AND created_at > now() - interval '15 minutes'`, [email, ip]);
  if ((fails?.e ?? 0) >= 5 || (fails?.i ?? 0) >= 15) redirect('/admin/login?err=locked');
  const u = await one<{ id: number; name: string; email: string; role: 'OWNER' | 'SUPPORT'; password_hash: string; active: boolean }>(
    'SELECT id, name, email, role, password_hash, active FROM users WHERE email = $1', [email]
  );
  const good = !!u && u.active && (await bcrypt.compare(password, u.password_hash));
  await q('INSERT INTO login_attempts (ip, email, ok) VALUES ($1,$2,$3)', [ip, email.slice(0, 200), good]);
  if (!good) redirect('/admin/login?err=1');
  const token = await signSession({ uid: u!.id, role: u!.role, name: u!.name, email: u!.email });
  cookies().set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 7 });
  redirect('/admin');
}

export async function logout() {
  cookies().delete(COOKIE);
  redirect('/admin/login');
}
