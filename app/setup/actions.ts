'use server';
import bcrypt from 'bcryptjs';
import { timingSafeEqual } from 'crypto';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { one, q } from '@/lib/db';
import { ROBOTS, RESULTS } from '@/lib/seed-data';
import { COOKIE, signSession } from '@/lib/session';

function safeEqual(a: string, b: string) {
  if (!a || !b) return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function setupOwner(fd: FormData) {
  const token = String(fd.get('token') || '');
  if (!safeEqual(token, process.env.SETUP_TOKEN || '')) redirect('/setup?err=token');
  const count = await one<{ n: number }>('SELECT count(*)::int AS n FROM users');
  if (count && count.n > 0) redirect('/admin/login');
  const v = z.object({ name: z.string().trim().min(1).max(80), email: z.string().trim().email(), password: z.string().min(10) })
    .safeParse({ name: fd.get('name'), email: fd.get('email'), password: fd.get('password') });
  if (!v.success) redirect(`/setup?token=${encodeURIComponent(token)}&err=form`);
  const u = await one<{ id: number }>(`INSERT INTO users (email, name, password_hash, role) VALUES ($1,$2,$3,'OWNER') RETURNING id`,
    [v.data.email.toLowerCase(), v.data.name, await bcrypt.hash(v.data.password, 12)]);
  for (const [slug, name, entries, price, sort, img] of ROBOTS) {
    await q(`INSERT INTO robots (slug, name, entries, price_cents, sort_order, image_url) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (slug) DO NOTHING`, [slug, name, entries, price, sort, img]);
  }
  for (const [slug, r] of Object.entries(RESULTS)) {
    const rb = await one<{ id: number }>('SELECT id FROM robots WHERE slug = $1', [slug]);
    if (!rb) continue;
    for (const [period, [ret, dd, trades, win, from]] of Object.entries(r.d)) {
      await q(`INSERT INTO results (robot_id, period, source, return_pct, max_dd_pct, trades, win_pct, lot, from_date, to_date)
               VALUES ($1,$2,'BACKTEST',$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (robot_id, period, source) DO NOTHING`, [rb.id, period, ret, dd, trades, win, r.lot, from, r.to]);
    }
  }
  const t = await signSession({ uid: u!.id, role: 'OWNER', name: v.data.name, email: v.data.email.toLowerCase() });
  (await cookies()).set(COOKIE, t, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 7 });
  redirect('/admin');
}
