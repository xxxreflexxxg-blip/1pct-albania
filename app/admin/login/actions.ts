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

// ───────── Harrove fjalëkalimin? (link në email, një përdorim, 30 minuta) ─────────
const shaHex = async (v: string) => (await import('node:crypto')).createHash('sha256').update(v).digest('hex');

export async function requestStaffReset(fd: FormData) {
  const email = String(fd.get('email') || '').trim().toLowerCase().slice(0, 200);
  const ip = ((await headers()).get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  const { emailEnabled, sendEmail } = await import('@/lib/terms-notify');
  if (!emailEnabled()) redirect('/admin/login/forgot?err=noemail');
  // kufiri: 3 kërkesa për email dhe 10 për IP në orë (nuk tregon nëse email-i ekziston)
  const n = await one<{ e: number; i: number }>(`SELECT count(*) FILTER (WHERE email = $1)::int AS e, count(*) FILTER (WHERE ip = $2)::int AS i
     FROM login_attempts WHERE email LIKE 'reset:%' AND created_at > now() - interval '1 hour'`, ['reset:' + email, ip]);
  await q('INSERT INTO login_attempts (ip, email, ok) VALUES ($1,$2,true)', [ip, 'reset:' + email]); // ok=true: nuk ndikon te bllokimi i hyrjes
  if ((n?.e ?? 0) < 3 && (n?.i ?? 0) < 10 && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) {
    const u = await one<{ id: number; name: string; email: string }>('SELECT id, name, email FROM users WHERE lower(email) = $1 AND active', [email]);
    if (u) {
      const { randomBytes } = await import('node:crypto');
      const token = randomBytes(32).toString('base64url');
      await q(`UPDATE staff_password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL`, [u.id]); // vetëm linku i fundit vlen
      await q(`INSERT INTO staff_password_resets (user_id, token_hash, expires_at, ip) VALUES ($1,$2, now() + interval '30 minutes', $3)`, [u.id, await shaHex(token), ip]);
      const { siteUrl } = await import('@/lib/site');
      const link = `${siteUrl()}/admin/login/reset?token=${token}`;
      await sendEmail(u.email, 'Rivendos fjalëkalimin e panelit — 1% Albania',
        `Përshëndetje ${u.name},\n\nDikush (me shumë mundësi ti) kërkoi të rivendosë fjalëkalimin e panelit të administrimit.\n\nHap këtë link për të vendosur një fjalëkalim të ri (vlen 30 minuta, vetëm një herë):\n${link}\n\nNëse nuk e kërkove ti, injoroje këtë email: fjalëkalimi yt nuk ndryshon.\n\nKërkesa nga IP: ${ip}\n\n1% Albania`).catch(() => {});
    }
  }
  redirect('/admin/login/forgot?sent=1');
}

export async function resetStaffPassword(fd: FormData) {
  const token = String(fd.get('token') || '');
  const p1 = String(fd.get('password') || ''), p2 = String(fd.get('password2') || '');
  const back = (e: string): never => redirect(`/admin/login/reset?token=${encodeURIComponent(token)}&err=${e}`);
  if (!/^[\w-]{30,80}$/.test(token)) redirect('/admin/login/reset?err=invalid');
  if (p1.length < 10) back('short');
  if (p1 !== p2) back('match');
  const r = await one<{ id: number; user_id: number }>(`SELECT r.id, r.user_id FROM staff_password_resets r JOIN users u ON u.id = r.user_id
     WHERE r.token_hash = $1 AND r.used_at IS NULL AND r.expires_at > now() AND u.active`, [await shaHex(token)]);
  if (!r) redirect('/admin/login/reset?err=invalid');
  // shënohet si i përdorur në të njëjtin hap (dy klikime njëkohësisht → vetëm njëri kalon)
  const used = await one(`UPDATE staff_password_resets SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id`, [r!.id]);
  if (!used) redirect('/admin/login/reset?err=invalid');
  // fjalëkalimi i ri + të gjitha hyrjet e vjetra (në çdo pajisje) bëhen të pavlefshme
  await q('UPDATE users SET password_hash = $2, session_version = session_version + 1 WHERE id = $1', [r!.user_id, await bcrypt.hash(p1, 12)]);
  await q(`DELETE FROM login_attempts WHERE NOT ok AND email = (SELECT email FROM users WHERE id = $1)`, [r!.user_id]);
  redirect('/admin/login?ok=reset');
}
