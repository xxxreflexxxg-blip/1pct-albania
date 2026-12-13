'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { requireOwner, requireUser } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { createOrder, logEvent } from '@/lib/orders';
import { onInstalled, onPaid } from '@/lib/telegram';
import { fulfillOrder } from '@/lib/accounts';
import { createCommissions, syncOrder } from '@/lib/aff/engine';

const id = (fd: FormData, k = 'id') => { const n = Number(fd.get(k)); if (!Number.isInteger(n) || n <= 0) throw new Error('ID e pavlefshme'); return n; };
const back = (fd: FormData, fallback: string) => { const b = String(fd.get('back') || ''); return b.startsWith('/admin') ? b : fallback; };

export async function setPayment(fd: FormData) {
  const s = await requireUser();
  const oid = id(fd); const status = String(fd.get('status'));
  if (!['PENDING', 'PAID', 'CANCELLED', 'REFUNDED'].includes(status)) throw new Error('Status i pavlefshëm');
  const ref = String(fd.get('ref') || '').trim() || null;
  const before = await one<{ payment_status: string; payment_method: string }>('SELECT payment_status, payment_method FROM orders WHERE id = $1', [oid]);
  // Whop dhe USDT konfirmohen automatikisht; me dorë i shënon vetëm owner-i
  if (s.role !== 'OWNER' && before && ['WHOP', 'CRYPTO'].includes(before.payment_method) && status !== before.payment_status) { const u = back(fd, `/admin/orders/${oid}`); redirect(u + (u.includes('?') ? '&' : '?') + 'err=auto'); }
  await q(`UPDATE orders SET payment_status = $2, paid_at = CASE WHEN $2 = 'PAID' THEN COALESCE(paid_at, now()) ELSE NULL END,
           paid_by = CASE WHEN $2 = 'PAID' THEN COALESCE(paid_by, 'MANUAL') ELSE NULL END,
           payment_ref = COALESCE($3, payment_ref), updated_at = now() WHERE id = $1`, [oid, status, ref]);
  await logEvent(oid, status === 'PAID' ? 'PAID' : 'PAYMENT_' + status, ref ? 'Ref: ' + ref : null, s.uid);
  if (status === 'PAID' && before?.payment_status !== 'PAID') { await fulfillOrder(oid).catch((e) => console.error('[fulfill]', e.message)); await createCommissions(oid).catch((e) => console.error('[aff]', e.message)); await onPaid(oid, s.name).catch(() => {}); }
  if (before?.payment_status === 'PAID' && status !== 'PAID') await syncOrder(oid, `Stafi: pagesa → ${status}`, s.uid).catch((e) => console.error('[aff sync]', e.message));
  revalidatePath('/admin', 'layout');
  redirect(back(fd, `/admin/orders/${oid}`));
}

export async function setInstall(fd: FormData) {
  const s = await requireUser();
  const oid = id(fd); const status = String(fd.get('status'));
  if (!['PENDING', 'IN_PROGRESS', 'DONE'].includes(status)) throw new Error('Status i pavlefshëm');
  const before = await one<{ install_status: string }>('SELECT install_status FROM orders WHERE id = $1', [oid]);
  await q(`UPDATE orders SET install_status = $2, installed_at = CASE WHEN $2 = 'DONE' THEN now() ELSE NULL END,
           assigned_to = COALESCE(assigned_to, $3), updated_at = now() WHERE id = $1`, [oid, status, s.uid]);
  await logEvent(oid, status === 'DONE' ? 'INSTALLED' : status === 'IN_PROGRESS' ? 'INSTALL_STARTED' : 'INSTALL_RESET', null, s.uid);
  if (status === 'DONE' && before?.install_status !== 'DONE') await onInstalled(oid, s.name).catch(() => {});
  revalidatePath('/admin', 'layout');
  redirect(back(fd, `/admin/orders/${oid}`));
}

export async function assignOrder(fd: FormData) {
  const s = await requireUser();
  const oid = id(fd); const uid = Number(fd.get('user')) || null;
  await q('UPDATE orders SET assigned_to = $2, updated_at = now() WHERE id = $1', [oid, uid]);
  const u = uid ? await one<{ name: string }>('SELECT name FROM users WHERE id = $1', [uid]) : null;
  await logEvent(oid, 'ASSIGNED', u ? 'Caktuar te ' + u.name : 'Pa caktim', s.uid);
  revalidatePath(`/admin/orders/${oid}`);
  redirect(`/admin/orders/${oid}`);
}

export async function addNote(fd: FormData) {
  const s = await requireUser();
  const oid = id(fd); const msg = String(fd.get('note') || '').trim().slice(0, 2000);
  if (msg) await logEvent(oid, 'NOTE', msg, s.uid);
  revalidatePath(`/admin/orders/${oid}`);
  redirect(`/admin/orders/${oid}`);
}

export async function updateCustomer(fd: FormData) {
  const s = await requireUser();
  const oid = id(fd);
  const v = z.object({ name: z.string().min(1).max(120), email: z.string().email().max(200), telegram: z.string().min(1).max(100), mt5: z.string().max(40).optional() })
    .parse({ name: fd.get('name'), email: fd.get('email'), telegram: fd.get('telegram'), mt5: String(fd.get('mt5') || '') });
  await q('UPDATE orders SET customer_name=$2, customer_email=$3, customer_telegram=$4, mt5_id=$5, updated_at=now() WHERE id=$1',
    [oid, v.name, v.email.toLowerCase(), v.telegram, v.mt5 || null]);
  await logEvent(oid, 'EDITED', 'U ndryshuan të dhënat e klientit', s.uid);
  revalidatePath(`/admin/orders/${oid}`);
  redirect(`/admin/orders/${oid}`);
}

export async function newOrder(fd: FormData) {
  const s = await requireUser();
  const v = z.object({
    robot: z.coerce.number().int().positive(), name: z.string().min(1).max(120), email: z.string().email(), telegram: z.string().min(1).max(100),
    mt5: z.string().max(40).optional(), method: z.enum(['WHOP', 'POK', 'CRYPTO', 'FREE', 'MANUAL']), paid: z.string().optional(), note: z.string().max(2000).optional(),
  }).parse(Object.fromEntries(fd));
  const o = await createOrder({ robotId: v.robot, name: v.name, email: v.email, telegram: v.telegram, mt5Id: v.mt5, method: v.method, source: 'MANUAL', userId: s.uid, notes: v.note || null });
  // vetëm owner-i mund ta krijojë porosinë si "të paguar"
  if (v.paid === 'on' && s.role === 'OWNER') {
    await q(`UPDATE orders SET payment_status='PAID', paid_at=now(), paid_by='MANUAL' WHERE id=$1`, [o.id]);
    await logEvent(o.id, 'PAID', 'Shënuar si e paguar gjatë krijimit', s.uid);
    await fulfillOrder(o.id).catch((e) => console.error('[fulfill]', e.message));
    await createCommissions(o.id).catch((e) => console.error('[aff]', e.message));
  }
  revalidatePath('/admin', 'layout');
  redirect(`/admin/orders/${o.id}`);
}

export async function deleteSamples() {
  await requireOwner();
  await q('DELETE FROM orders WHERE is_sample = TRUE');
  revalidatePath('/admin', 'layout');
  redirect('/admin/orders?ok=samples');
}

// ---------- Robotët (vetëm owner) ----------
const robotSchema = z.object({
  name: z.string().min(1).max(80), entries: z.coerce.number().int().min(1).max(100), pair: z.string().min(1).max(20),
  price: z.coerce.number().min(0).max(100000), whop: z.string().max(500).optional(), crypto: z.string().max(500).optional(),
  image: z.string().max(500).optional(), sort: z.coerce.number().int().optional(), active: z.string().optional(),
});
const url = (s?: string) => { const t = (s || '').trim(); if (!t) return null; if (!/^https:\/\//i.test(t) && !t.startsWith('/')) throw new Error('Linku duhet të fillojë me https://'); return t; };

/** Fusha e Whop pranon "plan_xxx" ose linkun e checkout-it (https://whop.com/checkout/plan_xxx). */
function whopFields(s?: string) {
  const t = (s || '').trim();
  if (!t) return { plan: null, link: null };
  const m = t.match(/plan_[A-Za-z0-9]+/);
  const plan = m ? m[0] : null;
  if (/^https:\/\//i.test(t)) return { plan, link: t };
  if (plan) return { plan, link: `https://whop.com/checkout/${plan}` };
  throw new Error('Whop: vendos plan ID (plan_…) ose linkun e checkout-it (https://whop.com/checkout/…)');
}

export async function saveRobot(fd: FormData) {
  await requireOwner();
  const rid = id(fd);
  const v = robotSchema.parse(Object.fromEntries(fd));
  const w = whopFields(v.whop);
  await q(`UPDATE robots SET name=$2, entries=$3, pair=$4, price_cents=$5, pay_link_pok=$6, pay_link_crypto=$7, image_url=$8, sort_order=$9, active=$10, whop_plan_id=$11, updated_at=now() WHERE id=$1`,
    [rid, v.name, v.entries, v.pair, Math.round(v.price * 100), w.link, url(v.crypto), url(v.image), v.sort ?? 0, v.active === 'on', w.plan]);
  revalidatePath('/admin/robots');
  redirect('/admin/robots?ok=1');
}

export async function addRobot(fd: FormData) {
  await requireOwner();
  const v = robotSchema.parse(Object.fromEntries(fd));
  const slug = v.name.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');
  const w = whopFields(v.whop);
  await q(`INSERT INTO robots (slug, name, entries, pair, price_cents, pay_link_pok, pay_link_crypto, image_url, sort_order, whop_plan_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [slug, v.name, v.entries, v.pair, Math.round(v.price * 100), w.link, url(v.crypto), url(v.image), v.sort ?? 99, w.plan]);
  revalidatePath('/admin/robots');
  redirect('/admin/robots?ok=1');
}

// ---------- Rezultatet (vetëm owner) ----------
export async function saveResult(fd: FormData) {
  await requireOwner();
  const v = z.object({
    robot: z.coerce.number().int().positive(), period: z.enum(['30D', '90D', 'YEAR']), source: z.enum(['REAL', 'DEMO', 'BACKTEST']),
    ret: z.coerce.number(), dd: z.coerce.number().min(0), trades: z.coerce.number().int().min(0), win: z.string().optional(),
    lot: z.string().max(20).optional(), from: z.string().optional(), to: z.string().optional(), verify: z.string().max(500).optional(),
  }).parse(Object.fromEntries(fd));
  await q(`INSERT INTO results (robot_id, period, source, return_pct, max_dd_pct, trades, win_pct, lot, from_date, to_date, verify_url, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now())
           ON CONFLICT (robot_id, period, source) DO UPDATE SET return_pct=EXCLUDED.return_pct, max_dd_pct=EXCLUDED.max_dd_pct, trades=EXCLUDED.trades,
             win_pct=EXCLUDED.win_pct, lot=EXCLUDED.lot, from_date=EXCLUDED.from_date, to_date=EXCLUDED.to_date, verify_url=EXCLUDED.verify_url, updated_at=now()`,
    [v.robot, v.period, v.source, v.ret, v.dd, v.trades, v.win ? Number(v.win) : null, v.lot || null, v.from || null, v.to || null, url(v.verify)]);
  revalidatePath('/admin/results');
  redirect('/admin/results?ok=1');
}

export async function deleteResult(fd: FormData) {
  await requireOwner();
  await q('DELETE FROM results WHERE id = $1', [id(fd)]);
  revalidatePath('/admin/results');
  redirect('/admin/results');
}

// ---------- Ekipi (vetëm owner) ----------
export async function addUser(fd: FormData) {
  await requireOwner();
  const v = z.object({ name: z.string().min(1).max(80), email: z.string().email(), password: z.string().min(10, 'Fjalëkalimi: të paktën 10 karaktere'), role: z.enum(['OWNER', 'SUPPORT']) })
    .parse(Object.fromEntries(fd));
  const exists = await one('SELECT 1 FROM users WHERE email = $1', [v.email.toLowerCase()]);
  if (exists) redirect('/admin/team?err=exists');
  await q('INSERT INTO users (email, name, password_hash, role) VALUES ($1,$2,$3,$4)', [v.email.toLowerCase(), v.name, await bcrypt.hash(v.password, 12), v.role]);
  revalidatePath('/admin/team');
  redirect('/admin/team?ok=1');
}

export async function toggleUser(fd: FormData) {
  const s = await requireOwner();
  const uid = id(fd);
  if (uid === s.uid) redirect('/admin/team?err=self');
  await q('UPDATE users SET active = NOT active, session_version = session_version + 1 WHERE id = $1', [uid]);
  revalidatePath('/admin/team');
  redirect('/admin/team');
}

export async function resetPassword(fd: FormData) {
  await requireOwner();
  const uid = id(fd); const p = String(fd.get('password') || '');
  if (p.length < 10) redirect('/admin/team?err=short');
  await q('UPDATE users SET password_hash = $2, session_version = session_version + 1 WHERE id = $1', [uid, await bcrypt.hash(p, 12)]);
  redirect('/admin/team?ok=pw');
}

// ---------- Cilësimet (vetëm owner) ----------
export async function saveSettings(fd: FormData) {
  await requireOwner();
  const { NETWORKS, NETWORK_INFO, setSetting } = await import('@/lib/settings');
  for (const n of NETWORKS) {
    const v = String(fd.get(`wallet_${n}`) || '').trim();
    if (v && !NETWORK_INFO[n].addrRe.test(v)) redirect(`/admin/settings?err=${n}`);
    await setSetting(`wallet_${n}`, v || null);
  }
  const rate = Number(String(fd.get('usdt_rate') || '1').replace(',', '.'));
  if (!(rate > 0.5 && rate < 2)) redirect('/admin/settings?err=rate');
  await setSetting('usdt_rate', String(rate));
  const sup = String(fd.get('support_tg') || '').trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '');
  if (sup && !/^[A-Za-z0-9_]{5,32}$/.test(sup)) redirect('/admin/settings?err=tg');
  await setSetting('support_tg', sup || null);
  const biz = String(fd.get('whop_company_id') || '').match(/biz_[A-Za-z0-9]+/);
  if (String(fd.get('whop_company_id') || '').trim() && !biz) redirect('/admin/settings?err=biz');
  await setSetting('whop_company_id', biz ? biz[0] : null);
  revalidatePath('/admin/settings');
  redirect('/admin/settings?ok=1');
}

// ---------- Telegram (vetëm owner) ----------
export async function activateBot() {
  await requireOwner();
  const { headers } = await import('next/headers');
  const { tg, tgEnabled, webhookSecret } = await import('@/lib/telegram');
  const { setSetting } = await import('@/lib/settings');
  if (!tgEnabled()) redirect('/admin/settings?tg=notoken#telegram');
  let err = '';
  try {
    const me = await tg<{ username: string }>('getMe', {});
    await setSetting('tg_bot_username', me.username);
    const h = await headers();
    const host = h.get('x-forwarded-host') || h.get('host') || '';
    const proto = h.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https');
    const site = `${proto}://${host}`;
    await setSetting('site_url', site);
    await tg('setWebhook', { url: `${site}/api/telegram/webhook`, secret_token: webhookSecret(), allowed_updates: ['message'], drop_pending_updates: true });
    await tg('setMyCommands', { commands: [{ command: 'start', description: 'Lidhu me supportin' }] }).catch(() => {});
  } catch (e) {
    err = (e as Error).message;
  }
  revalidatePath('/admin/settings');
  redirect(err ? `/admin/settings?tg=err&m=${encodeURIComponent(err.slice(0, 200))}#telegram` : '/admin/settings?tg=ok#telegram');
}

export async function newTgCode() {
  await requireOwner();
  const { setSetting } = await import('@/lib/settings');
  await setSetting('tg_link_code', Math.random().toString(36).slice(2, 8).toUpperCase());
  revalidatePath('/admin/settings');
  redirect('/admin/settings#telegram');
}

export async function unlinkTgGroup() {
  await requireOwner();
  const { setSetting } = await import('@/lib/settings');
  await setSetting('tg_group_id', null);
  await setSetting('tg_group_title', null);
  revalidatePath('/admin/settings');
  redirect('/admin/settings#telegram');
}

export async function runChecksNow() {
  await requireUser();
  const { checkTrc20 } = await import('@/lib/trc20');
  const { runCleanup } = await import('@/lib/cleanup');
  await checkTrc20({ force: true }).catch(() => {});
  await runCleanup({ force: true }).catch(() => {});
  revalidatePath('/admin', 'layout');
  redirect('/admin/settings?ok=checks#verifikimi');
}

// ---------- Fshirja e porosive (vetëm owner) ----------
export async function deleteOrders(fd: FormData) {
  await requireOwner();
  const back = String(fd.get('back') || '/admin/orders');
  const safeBack = back.startsWith('/admin/orders') ? back : '/admin/orders';
  if (fd.get('confirm') !== 'on') redirect(safeBack + (safeBack.includes('?') ? '&' : '?') + 'ok=confirm');
  const raw = [...fd.getAll('ids'), ...String(fd.get('all') || '').split(',')];
  const ids = [...new Set(raw.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 500);
  let skipped = 0;
  if (ids.length) {
    const ph = ids.map((_, i) => '$' + (i + 1)).join(',');
    // porositë e paguara me pranim kushtesh ruhen si provë për mosmarrëveshje pagesash
    const keep = await q<{ id: number }>(`SELECT o.id FROM orders o JOIN terms_acceptances a ON a.order_id = o.id WHERE o.id IN (${ph}) AND o.payment_status IN ('PAID','REFUNDED')`, ids);
    const keepSet = new Set(keep.map((k) => k.id)); skipped = keepSet.size;
    const del = ids.filter((i) => !keepSet.has(i));
    if (del.length) {
      const ph2 = del.map((_, i) => '$' + (i + 1)).join(',');
      await q(`DELETE FROM terms_acceptances WHERE order_id IN (${ph2})`, del);
      // historiku dhe fotot e pagesës fshihen bashkë me porosinë (ON DELETE CASCADE)
      await q(`DELETE FROM orders WHERE id IN (${ph2})`, del);
    }
    ids.length = 0; ids.push(...del);
  }
  revalidatePath('/admin', 'layout');
  const clean = safeBack.replace(/[?&]ok=[^&]*/g, '');
  const sk = skipped ? '&skip=' + skipped : '';
  if (clean.startsWith('/admin/orders/') && /\/\d+$/.test(clean)) redirect(skipped && !ids.length ? clean + '?ok=kept' : '/admin/orders?ok=deleted&n=' + ids.length + sk);
  redirect(clean + (clean.includes('?') ? '&' : '?') + 'ok=deleted&n=' + ids.length + sk);
}
