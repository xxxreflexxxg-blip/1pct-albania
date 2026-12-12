'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { one, q } from '@/lib/db';
import { requireOwner, requireUser } from '@/lib/auth';
import { ACTIVATION_TTL_H, claimPendingOrders, createToken, sendActivation, siteUrl } from '@/lib/accounts';

const idOf = (fd: FormData) => Number(fd.get('id'));
const back = (id: number, qs: string) => redirect(`/admin/customers/${id}?${qs}`);

export async function resendActivation(fd: FormData) {
  await requireUser();
  const id = idOf(fd);
  const ch = String(fd.get('channel') || '');
  const used = await sendActivation(id, { force: ch === 'TELEGRAM' ? 'TELEGRAM' : ch === 'EMAIL' ? 'EMAIL' : undefined }).catch(() => null);
  back(id, used ? `ok=sent&ch=${used}` : 'err=nochannel');
}

/** Link aktivizimi për t'ia dhënë klientit me dorë (vetëm pronari). Shfaqet një herë; vlen 48 orë dhe përdoret një herë. */
export async function manualActivationLink(fd: FormData) {
  const s = await requireOwner();
  const id = idOf(fd);
  const c = await one<{ status: string }>('SELECT status FROM customers WHERE id = $1', [id]);
  if (!c || c.status !== 'PENDING') back(id, 'err=notpending');
  const raw = await createToken(id, 'ACTIVATE', ACTIVATION_TTL_H * 60, 'MANUAL');
  await q(`INSERT INTO order_events (order_id, type, message, user_id) SELECT id, 'NOTE', $2, $3 FROM orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [id, 'U gjenerua një link aktivizimi manual për llogarinë.', s.uid]);
  // linku nuk vendoset në URL (historik/logje): ruhet 2 minuta në një cookie të mbrojtur vetëm për këtë faqe
  (await cookies()).set('gg_actlink', `${id}|${await siteUrl()}/account/activate?token=${raw}`, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/admin/customers', maxAge: 120 });
  back(id, 'ok=link');
}

export async function correctEmail(fd: FormData) {
  const s = await requireOwner();
  const id = idOf(fd);
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const reason = String(fd.get('reason') || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) back(id, 'err=email');
  if (reason.length < 5) back(id, 'err=reason');
  if (!fd.get('confirm')) back(id, 'err=confirm');
  const taken = await one('SELECT id FROM customers WHERE lower(email) = $1 AND id <> $2', [email, id]);
  if (taken) back(id, 'err=taken');
  const old = await one<{ email: string }>('SELECT email FROM customers WHERE id = $1', [id]);
  if (!old) redirect('/admin/customers');
  // vetëm këtu lejohet ndryshimi i email-it (trigger-i e bllokon në çdo rast tjetër); email-i i ri duhet vërtetuar sërish, sesionet mbyllen
  await q(`WITH s AS (SELECT set_config('gg.email_correction', 'on', true) AS x)
    UPDATE customers SET email = $2, email_verified_at = NULL, session_version = session_version + 1 FROM s WHERE customers.id = $1`, [id, email]);
  await q('INSERT INTO customer_email_changes (customer_id, old_email, new_email, changed_by, reason) VALUES ($1,$2,$3,$4,$5)', [id, old!.email, email, s.uid, reason.slice(0, 500)]);
  revalidatePath('/admin/customers');
  back(id, 'ok=email');
}

export async function setDisabled(fd: FormData) {
  await requireOwner();
  const id = idOf(fd);
  const disable = fd.get('disable') === '1';
  await q(`UPDATE customers SET session_version = session_version + 1,
    status = CASE WHEN $2 THEN 'DISABLED' WHEN password_hash IS NULL THEN 'PENDING' ELSE 'ACTIVE' END WHERE id = $1`, [id, disable]);
  back(id, disable ? 'ok=disabled' : 'ok=enabled');
}

export async function claimNow(fd: FormData) {
  await requireUser();
  const id = idOf(fd);
  const n = await claimPendingOrders(id);
  back(id, `ok=claimed&n=${n}`);
}
