'use server';
import bcrypt from 'bcryptjs';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { one, q } from '@/lib/db';
import { COOKIE, signSession } from '@/lib/session';

const DUMMY_HASH = '$2a$12$mFkAIs7wKmcvKJoYmWUgxuJfyTraghrdVQekq9jMWR6.c06/26pC6';

export async function login(fd: FormData) {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const password = String(fd.get('password') || '');
  const ip = ((await headers()).get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  // Mbrojtje: pas 5 përpjekjesh të gabuara për një email (ose 15 nga e njëjta IP) në 15 min → bllokim
  const fails = await one<{ e: number; i: number }>(
    `SELECT count(*) FILTER (WHERE email = $1)::int AS e, count(*) FILTER (WHERE ip = $2)::int AS i
     FROM login_attempts WHERE NOT ok AND created_at > now() - interval '15 minutes'`, [email, ip]);
  if ((fails?.e ?? 0) >= 5 || (fails?.i ?? 0) >= 15) redirect('/admin/login?err=locked');
  const u = await one<{ id: number; name: string; email: string; role: 'OWNER' | 'SUPPORT'; password_hash: string; active: boolean; session_version: number }>(
    'SELECT id, name, email, role, password_hash, active, session_version FROM users WHERE email = $1', [email]
  );
  // krahasimi bëhet gjithmonë (edhe kur email-i s'ekziston), që koha e përgjigjes të mos tregojë cilat email-e janë në sistem
  const match = await bcrypt.compare(password, u?.password_hash || DUMMY_HASH);
  const good = !!u && u.active && match;
  await q('INSERT INTO login_attempts (ip, email, ok) VALUES ($1,$2,$3)', [ip, email.slice(0, 200), good]);
  if (!good) redirect('/admin/login?err=1');
  const token = await signSession({ uid: u!.id, role: u!.role, name: u!.name, email: u!.email, sv: u!.session_version });
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 7 });
  redirect('/admin');
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect('/admin/login');
}
