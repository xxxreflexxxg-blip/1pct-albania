'use server';
import bcrypt from 'bcryptjs';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { one, q } from '@/lib/db';
import { clearCustomerSession, getCustomer, setCustomerSession } from '@/lib/customer-session';
import { claimPendingOrders, consumeToken, createToken, findCustomerByEmail, sendActivation, sendReset, sendVerifyEmail, TGLINK_TTL_MIN } from '@/lib/accounts';
import { emailEnabled, sendEmail } from '@/lib/terms-notify';
import { refundState } from '@/lib/customer-refund';
import { refundCalc } from '@/lib/terms';
import { logEvent } from '@/lib/orders';
import { notifyOrder } from '@/lib/telegram';
import { syncOrder } from '@/lib/aff/engine';
import { siteUrl } from '@/lib/accounts';
import { botUsername, tgEnabled } from '@/lib/telegram';
import { cookies } from 'next/headers';
import { bindVisitorToCustomer } from '@/lib/aff/engine';
const bindVid = async (cid: number) => bindVisitorToCustomer((await cookies()).get('gg_vid')?.value || null, cid).catch(() => {});

const DUMMY_HASH = '$2a$12$mFkAIs7wKmcvKJoYmWUgxuJfyTraghrdVQekq9jMWR6.c06/26pC6';
const ip = async () => ((await headers()).get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
const enc = encodeURIComponent;

/** Vetëm rrugë të brendshme (pa //, pa protokoll), që linku i hyrjes të mos përdoret për ridrejtim jashtë faqes. */
function safeNext(v: unknown) {
  const s = String(v || '');
  return /^\/(?!\/)[A-Za-z0-9\-._~/?#&=%]*$/.test(s) && !s.startsWith('/admin') ? s : '/account';
}

function pwError(p: string, c: string) {
  if (p.length < 10) return 'short';
  if (p.length > 128) return 'long';
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return 'weak';
  if (p !== c) return 'mismatch';
  return null;
}

async function limited(key: string, perKey: number, perIp: number) {
  const r = await one<{ e: number; i: number }>(
    `SELECT count(*) FILTER (WHERE email = $1)::int AS e, count(*) FILTER (WHERE ip = $2 AND email LIKE $3)::int AS i
     FROM login_attempts WHERE NOT ok AND created_at > now() - interval '15 minutes'`, [key, await ip(), key.slice(0, 2) + '%']);
  return (r?.e ?? 0) >= perKey || (r?.i ?? 0) >= perIp;
}
const attempt = async (key: string, ok: boolean) => { await q('INSERT INTO login_attempts (ip, email, ok) VALUES ($1,$2,$3)', [await ip(), key.slice(0, 200), ok]); };

export async function login(fd: FormData) {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const password = String(fd.get('password') || '');
  const next = safeNext(fd.get('next'));
  const back = (err: string) => redirect(`/account/login?err=${err}&email=${enc(email)}&next=${enc(next)}`);
  const key = 'c:' + email;
  if (await limited(key, 5, 15)) back('locked');
  const c = await one<{ id: number; status: string; password_hash: string | null; session_version: number }>(
    'SELECT id, status, password_hash, session_version FROM customers WHERE lower(email) = $1', [email]);
  const match = await bcrypt.compare(password, c?.password_hash || DUMMY_HASH);
  const good = !!c && c.status === 'ACTIVE' && !!c.password_hash && match;
  await attempt(key, good);
  if (!good) {
    if (c && c.status === 'PENDING') back('pending');
    if (c && c.status === 'DISABLED' && match) back('disabled');
    back('1');
  }
  await q('UPDATE customers SET last_login_at = now() WHERE id = $1', [c!.id]);
  await setCustomerSession(c!);
  await claimPendingOrders(c!.id);
  await bindVid(c!.id);
  redirect(next);
}

export async function logout() { await clearCustomerSession(); redirect('/account/login?out=1'); }

/** Përgjigja është gjithmonë e njëjtë, që forma të mos tregojë cilat email-e kanë llogari. */
export async function forgot(fd: FormData) {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const key = 'f:' + email;
  if (!(await limited(key, 3, 10))) {
    await attempt(key, false); // numërohet si kërkesë (për kufirin), jo si gabim hyrjeje
    const c = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? await findCustomerByEmail(email) : null;
    if (c) await sendReset(c.id).catch((e) => console.error('[forgot]', (e as Error).message));
  }
  redirect('/account/forgot?sent=1');
}

async function setPasswordWithToken(fd: FormData, purpose: 'ACTIVATE' | 'RESET', page: string) {
  const token = String(fd.get('token') || '');
  const p = String(fd.get('password') || ''), c2 = String(fd.get('confirm') || '');
  const err = pwError(p, c2);
  if (err) redirect(`/account/${page}?token=${enc(token)}&err=${err}`);
  const t = await consumeToken(token, purpose);
  if (!t) redirect(`/account/${page}?token=${enc(token)}&err=expired`);
  const hash = await bcrypt.hash(p, 12);
  const c = await one<{ id: number; session_version: number }>(
    `UPDATE customers SET password_hash = $2, session_version = session_version + 1,
       status = CASE WHEN status = 'PENDING' THEN 'ACTIVE' ELSE status END,
       activated_at = COALESCE(activated_at, CASE WHEN $3 THEN now() END),
       email_verified_at = COALESCE(email_verified_at, CASE WHEN $4 THEN now() END), last_login_at = now()
     WHERE id = $1 AND status <> 'DISABLED' RETURNING id, session_version`, [t!.customer_id, hash, purpose === 'ACTIVATE', t!.channel === 'EMAIL']);
  if (!c) redirect(`/account/${page}?token=${enc(token)}&err=expired`);
  await q(`UPDATE customer_tokens SET used_at = now() WHERE customer_id = $1 AND purpose IN ('ACTIVATE','RESET') AND used_at IS NULL`, [c!.id]);
  await setCustomerSession(c!);
  await claimPendingOrders(c!.id);
  await bindVid(c!.id);
  const nx = safeNext(fd.get('next'));
  redirect(purpose === 'ACTIVATE' ? (nx !== '/account' ? nx : '/account?welcome=1') : '/account?msg=pw');
}
export async function activate(fd: FormData) { await setPasswordWithToken(fd, 'ACTIVATE', 'activate'); }
export async function resetPassword(fd: FormData) { await setPasswordWithToken(fd, 'RESET', 'reset'); }

export async function changePassword(fd: FormData) {
  const me = await getCustomer(); if (!me) redirect('/account/login');
  const cur = String(fd.get('current') || ''), p = String(fd.get('password') || ''), c2 = String(fd.get('confirm') || '');
  const key = 'p:' + me!.id;
  if (await limited(key, 5, 15)) redirect('/account?pwerr=locked#security');
  const row = await one<{ password_hash: string }>('SELECT password_hash FROM customers WHERE id = $1', [me!.id]);
  const ok = !!row?.password_hash && (await bcrypt.compare(cur, row.password_hash));
  await attempt(key, ok);
  if (!ok) redirect('/account?pwerr=current#security');
  const err = pwError(p, c2);
  if (err) redirect(`/account?pwerr=${err}#security`);
  // version i ri sesioni: të gjitha pajisjet e tjera dalin automatikisht
  const c = await one<{ id: number; session_version: number }>('UPDATE customers SET password_hash = $2, session_version = session_version + 1 WHERE id = $1 RETURNING id, session_version', [me!.id, await bcrypt.hash(p, 12)]);
  await setCustomerSession(c!);
  redirect('/account?msg=pw#security');
}

export async function updateName(fd: FormData) {
  const me = await getCustomer(); if (!me) redirect('/account/login');
  const name = String(fd.get('name') || '').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 80) redirect('/account?nameerr=1#profile');
  await q('UPDATE customers SET name = $2 WHERE id = $1', [me!.id, name]);
  redirect('/account?msg=name#profile');
}

export async function connectTelegram() {
  const me = await getCustomer(); if (!me) redirect('/account/login');
  const bot = tgEnabled() ? await botUsername() : null;
  if (!bot) redirect('/account?msg=tgoff#profile');
  const raw = await createToken(me!.id, 'TGLINK', TGLINK_TTL_MIN);
  redirect(`https://t.me/${bot}?start=c${raw}`);
}

export async function requestVerify() {
  const me = await getCustomer(); if (!me) redirect('/account/login');
  const key = 'v:' + me!.id;
  if (await limited(key, 3, 10)) redirect('/account?msg=verifywait#profile');
  await attempt(key, false);
  const ok = await sendVerifyEmail(me!.id).catch(() => false);
  redirect(`/account?msg=${ok ? 'verifysent' : 'verifyoff'}#profile`);
}

export async function verifyEmail(fd: FormData) {
  const t = await consumeToken(String(fd.get('token') || ''), 'VERIFY');
  if (!t) redirect('/account/verify?err=expired');
  await q('UPDATE customers SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1', [t!.customer_id]);
  await claimPendingOrders(t!.customer_id);
  redirect('/account?msg=verified');
}

/** Regjistrim i hapur (p.sh. për programin e partnerëve): llogaria krijohet vetëm pasi klienti konfirmon email-in me linkun. */
export async function register(fd: FormData) {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const name = String(fd.get('name') || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  const next = safeNext(fd.get('next'));
  const lang = fd.get('lang') === 'sq' ? 'sq' : 'en';
  const back = (err: string) => redirect(`/account/register?err=${err}&next=${enc(next)}&email=${enc(email)}`);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) back('email');
  if (name.length < 2) back('name');
  if (!emailEnabled()) back('mail');
  const key = 'r:' + email;
  if (await limited(key, 3, 10)) back('wait');
  await attempt(key, false);
  const ex = await findCustomerByEmail(email);
  if (!ex) {
    const c = await one<{ id: number }>(`INSERT INTO customers (email, name, status, delivery_method, lang) VALUES ($1,$2,'PENDING','EMAIL',$3) ON CONFLICT ((lower(email))) DO NOTHING RETURNING id`, [email, name, lang]);
    if (c) await sendActivation(c.id, { next, signup: true }).catch((e) => console.error('[register]', (e as Error).message));
  } else if (ex.status === 'PENDING') await sendActivation(ex.id, { next, signup: true }).catch(() => {});
  else if (ex.status === 'ACTIVE') {
    // llogaria ekziston: i dërgojmë pronarit (vetëm në email-in e vet) linkun e hyrjes dhe të rivendosjes së fjalëkalimit
    const site = await siteUrl();
    const sq = lang === 'sq';
    await sendEmail(ex.email, sq ? 'Ke tashmë një llogari — 1% Albania' : 'You already have an account — 1% Albania',
      sq ? `Përshëndetje,\n\nDikush (ndoshta ti) u përpoq të krijojë një llogari me këtë email, por ajo ekziston tashmë.\n\nHyr këtu: ${site}/account/login?next=${enc(next)}&email=${enc(email)}\nHarrove fjalëkalimin? ${site}/account/forgot?email=${enc(email)}\n\nNëse nuk ishe ti, injoroje këtë mesazh.\n\nTheonepercent · 1% Albania`
         : `Hello,\n\nSomeone (probably you) tried to create an account with this email, but it already exists.\n\nSign in here: ${site}/account/login?next=${enc(next)}&email=${enc(email)}\nForgot your password? ${site}/account/forgot?email=${enc(email)}\n\nIf this wasn't you, you can ignore this message.\n\nTheonepercent · 1% Albania`).catch(() => {});
  }
  // e njëjta përgjigje edhe kur llogaria ekziston (pa zbuluar cilat email-e janë të regjistruar)
  redirect(`/account/register?sent=1&next=${enc(next)}`);
}

/**
 * Klienti kërkon rimbursim nga llogaria e vet. Afati kontrollohet në server: pas 72 orëve nga njoftimi i instalimit
 * kërkesa për ndryshim mendjeje nuk pranohet më (edhe nëse dikush e dërgon formularin me dorë).
 */
export async function requestRefund(fd: FormData) {
  const me = await getCustomer(); if (!me) redirect('/account/login');
  const number = Number(fd.get('number'));
  const page = `/account/transactions/${number}`;
  const reason = String(fd.get('reason') || 'CHANGE_OF_MIND');
  const message = String(fd.get('message') || '').trim().replace(/\s+/g, ' ').slice(0, 1000);
  if (!fd.get('confirm')) redirect(`${page}?refund=confirm#refund`);
  if (!['CHANGE_OF_MIND', 'DEFECT', 'NON_DELIVERY'].includes(reason)) redirect(`${page}?refund=invalid#refund`);
  if (reason !== 'CHANGE_OF_MIND' && message.length < 10) redirect(`${page}?refund=describe#refund`);
  const o = await one<{ id: number }>('SELECT id FROM orders WHERE number = $1 AND customer_id = $2', [number, me!.id]);
  if (!o) redirect('/account');
  const st = await refundState(o!.id, me!.id);
  if (st.phase === 'REQUESTED' || st.phase === 'DONE') redirect(`${page}?refund=exists#refund`);
  if (st.phase === 'CLOSED' || st.phase === 'NA' || !st.acc) redirect(`${page}?refund=closed#refund`);
  const acc = st.acc!;
  const type = reason !== 'CHANGE_OF_MIND' ? reason : st.phase === 'BEFORE_INSTALL' && !acc.installation_activated_at ? 'BEFORE_WORK' : 'CHANGE_OF_MIND';
  const now = new Date();
  const calc = refundCalc({ ...acc, refund_type: type as never, refund_requested_at: now.toISOString() });
  const status = calc.manual ? 'MANUAL_REVIEW' : calc.eligible === false ? 'INELIGIBLE' : 'REQUESTED';
  if (status === 'INELIGIBLE') redirect(`${page}?refund=closed#refund`);
  const label: Record<string, string> = { CHANGE_OF_MIND: 'Ndryshim mendjeje', BEFORE_WORK: 'Anulim para instalimit', DEFECT: 'Defekt', NON_DELIVERY: 'Mosdorëzim' };
  // vetëm një kërkesë: përditësimi bëhet vetëm nëse ende s'ka kërkesë (mbron nga klikimet e dyfishta)
  const upd = await one<{ id: number }>(`UPDATE terms_acceptances SET refund_type = $2, refund_requested_at = $3, refund_status = $4,
      refund_notes = concat_ws(E'\\n', refund_notes, $5::text), updated_at = now() WHERE id = $1 AND refund_status = 'NONE' RETURNING id`,
    [acc.id, type, now.toISOString(), status, `Kërkesë nga klienti në llogari (${label[type]})${message ? ': ' + message : ''}`]);
  if (!upd) redirect(`${page}?refund=exists#refund`);
  await logEvent(o!.id, 'NOTE', `Klienti kërkoi rimbursim nga llogaria (${label[type]}) · statusi: ${status}`, null);
  await syncOrder(o!.id, `Kërkesë rimbursimi nga klienti (${status})`).catch(() => {});
  const eur = (c: number | null) => (c == null ? '—' : '€' + (c / 100).toFixed(2));
  await notifyOrder(o!.id, null,
    `💸 <b>Kërkesë rimbursimi</b> nga klienti · #GG-${number}\nLloji: ${label[type]}\nShuma për t'u kthyer: ${calc.manual ? 'shqyrtim manual' : eur(calc.refund)}\n${message ? 'Mesazhi: ' + message.replace(/[<>&]/g, '') + '\n' : ''}Shqyrtoje te Paneli → Terms Acceptance.`).catch(() => {});
  if (emailEnabled()) {
    const sq = me!.lang === 'sq';
    await sendEmail(me!.email, sq ? `Kërkesa për rimbursim u mor — porosia GG-${number}` : `Refund request received — order GG-${number}`,
      sq ? `Përshëndetje ${me!.name},\n\nE morëm kërkesën tënde për rimbursim për porosinë GG-${number} më ${now.toLocaleString('en-GB', { timeZone: 'Asia/Dubai' })} (Dubai). Kjo është ora që vlen për afatin.\n\n${calc.manual ? 'Ekipi ynë do ta shqyrtojë dhe do të të kontaktojë.' : `Shuma e parashikuar për t'u kthyer: ${eur(calc.refund)}.`} Pas aprovimit, paratë kthehen në mënyrën fillestare të pagesës.\n\nTheonepercent · 1% Albania`
         : `Hello ${me!.name},\n\nWe received your refund request for order GG-${number} on ${now.toLocaleString('en-GB', { timeZone: 'Asia/Dubai' })} (Dubai time). This time is what counts for the refund period.\n\n${calc.manual ? 'Our team will review it and contact you.' : `Expected refund amount: ${eur(calc.refund)}.`} Once approved, the money is returned to your original payment method.\n\nTheonepercent · 1% Albania`).catch(() => {});
  }
  redirect(`${page}?refund=sent#refund`);
}
