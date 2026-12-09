'use server';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { one } from '@/lib/db';
import { COOKIE, signSession } from '@/lib/session';

export async function login(fd: FormData) {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const password = String(fd.get('password') || '');
  const u = await one<{ id: number; name: string; email: string; role: 'OWNER' | 'SUPPORT'; password_hash: string; active: boolean }>(
    'SELECT id, name, email, role, password_hash, active FROM users WHERE email = $1', [email]
  );
  if (!u || !u.active || !(await bcrypt.compare(password, u.password_hash))) redirect('/admin/login?err=1');
  const token = await signSession({ uid: u!.id, role: u!.role, name: u!.name, email: u!.email });
  cookies().set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 7 });
  redirect('/admin');
}

export async function logout() {
  cookies().delete(COOKIE);
  redirect('/admin/login');
}
