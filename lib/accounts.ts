// Llogaritë e klientëve: krijimi automatik pas pagesës, lidhja e blerjeve dhe linket e sigurta të aktivizimit.
import 'server-only';
import { createHash, randomBytes } from 'crypto';
import { one, q } from './db';
import { logEvent } from './orders';
import { getSettings } from './settings';
import { emailEnabled, sendEmail } from './terms-notify';
import { botUsername, tg, tgEnabled } from './telegram';

export const ACTIVATION_TTL_H = 48;
export const RESET_TTL_MIN = 60;
export const TGLINK_TTL_MIN = 30;
export const ACCOUNT_EXISTS_MSG = 'An account with this email address already exists. Please sign in to continue with your purchase.';

export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

export async function siteUrl() {
  const st = await getSettings();
  return (process.env.PUBLIC_SITE_URL || st.site_url || 'https://www.oneggbot.com').replace(/\/$/, '');
}

export function findCustomerByEmail(email: string) {
  return one<{ id: number; email: string; name: string; status: string; telegram_chat_id: string | null; delivery_method: string; lang: string }>(
    'SELECT id, email, name, status, telegram_chat_id, delivery_method, lang FROM customers WHERE lower(email) = lower($1)', [email.trim()]);
}

/** Krijon një token të ri (vetëm hash-i ruhet në databazë) dhe çaktivizon të vjetrit për të njëjtin qëllim. */
export async function createToken(customerId: number, purpose: 'ACTIVATE' | 'RESET' | 'TGLINK' | 'VERIFY', minutes: number, channel: string | null = null) {
  const raw = randomBytes(32).toString('base64url');
  await q(`UPDATE customer_tokens SET used_at = now() WHERE customer_id = $1 AND purpose = $2 AND used_at IS NULL`, [customerId, purpose]);
  await q(`INSERT INTO customer_tokens (customer_id, purpose, token_hash, channel, expires_at) VALUES ($1,$2,$3,$4, now() + make_interval(mins => $5))`,
    [customerId, purpose, hashToken(raw), channel, minutes]);
  return raw;
}

/** Kontrollon tokenin pa e përdorur (për të shfaqur formularin). */
export async function peekToken(raw: string, purpose: string) {
  if (!/^[A-Za-z0-9_-]{30,80}$/.test(raw || '')) return null;
  return one<{ id: number; customer_id: number; channel: string | null }>(
    `SELECT id, customer_id, channel FROM customer_tokens WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()`, [hashToken(raw), purpose]);
}
/** Përdor tokenin një herë të vetme (atomikisht). */
export async function consumeToken(raw: string, purpose: string) {
  if (!/^[A-Za-z0-9_-]{30,80}$/.test(raw || '')) return null;
  return one<{ id: number; customer_id: number; channel: string | null }>(
    `UPDATE customer_tokens SET used_at = now() WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now() RETURNING id, customer_id, channel`, [hashToken(raw), purpose]);
}

type Msg = { subject: string; text: string };
function activationMsg(lang: string, name: string, link: string, product: string | null, signup = false): Msg {
  if (signup) return lang === 'sq'
    ? { subject: 'Konfirmo email-in dhe krijo llogarinë — 1% Albania', text: `Përshëndetje ${name},\n\nKonfirmo email-in dhe vendos fjalëkalimin këtu (vlen ${ACTIVATION_TTL_H} orë, përdoret një herë):\n${link}\n\nNëse nuk e kërkove ti, injoroje këtë mesazh.\n\nTheonepercent · 1% Albania` }
    : { subject: 'Confirm your email and create your account — 1% Albania', text: `Hello ${name},\n\nConfirm your email and choose a password here (valid for ${ACTIVATION_TTL_H} hours, single use):\n${link}\n\nIf you did not request this, ignore this message.\n\nTheonepercent · 1% Albania` };
  if (lang === 'sq') return {
    subject: 'Aktivizo llogarinë tënde — 1% Albania',
    text: `Përshëndetje ${name},\n\nFaleminderit për blerjen${product ? ` e ${product}` : ''}. Krijuam llogarinë tënde në 1% Albania.\n\nVendos fjalëkalimin dhe aktivizo llogarinë këtu (linku vlen ${ACTIVATION_TTL_H} orë dhe përdoret një herë):\n${link}\n\nPas aktivizimit hyr te ${link.split('/account')[0]}/account për të parë blerjet, historinë e pagesave dhe statusin e instalimit.\n\nNëse nuk e ke bërë ti këtë blerje, injoroje këtë mesazh.\n\nTheonepercent · 1% Albania`,
  };
  return {
    subject: 'Activate your account — 1% Albania',
    text: `Hello ${name},\n\nThank you for your purchase${product ? ` of ${product}` : ''}. We have created your 1% Albania account.\n\nSet your password and activate your account here (the link is valid for ${ACTIVATION_TTL_H} hours and can be used once):\n${link}\n\nAfter activation, sign in at ${link.split('/account')[0]}/account to see your purchases, payment history and installation status.\n\nIf you did not make this purchase, you can ignore this message.\n\nTheonepercent · 1% Albania`,
  };
}
function resetMsg(lang: string, name: string, link: string): Msg {
  if (lang === 'sq') return { subject: 'Ndrysho fjalëkalimin — 1% Albania', text: `Përshëndetje ${name},\n\nKërkove të ndryshosh fjalëkalimin. Vendos një të ri këtu (linku vlen ${RESET_TTL_MIN} minuta dhe përdoret një herë):\n${link}\n\nNëse nuk e kërkove ti, injoroje këtë mesazh: fjalëkalimi yt nuk ndryshon.\n\nTheonepercent · 1% Albania` };
  return { subject: 'Reset your password — 1% Albania', text: `Hello ${name},\n\nYou asked to reset your password. Choose a new one here (the link is valid for ${RESET_TTL_MIN} minutes and can be used once):\n${link}\n\nIf you did not request this, ignore this message: your password will not change.\n\nTheonepercent · 1% Albania` };
}

/** Dërgon linkun e aktivizimit në kanalin që zgjodhi klienti. Kthen kanalin e përdorur ose null (nëse s’ka kanal të gatshëm). */
export async function sendActivation(customerId: number, opts: { product?: string | null; force?: 'EMAIL' | 'TELEGRAM'; next?: string | null; signup?: boolean } = {}) {
  const c = await one<{ id: number; email: string; name: string; status: string; telegram_chat_id: string | null; delivery_method: string; lang: string }>(
    'SELECT id, email, name, status, telegram_chat_id, delivery_method, lang FROM customers WHERE id = $1', [customerId]);
  if (!c || c.status !== 'PENDING') return null;
  const want = opts.force || c.delivery_method;
  const site = await siteUrl();
  if (want === 'EMAIL' && emailEnabled()) {
    const raw = await createToken(c.id, 'ACTIVATE', ACTIVATION_TTL_H * 60, 'EMAIL');
    const nx = opts.next && /^\/(?!\/)[\w\-/]*$/.test(opts.next) ? `&next=${encodeURIComponent(opts.next)}` : '';
    const m = activationMsg(c.lang, c.name, `${site}/account/activate?token=${raw}${nx}`, opts.product || null, !!opts.signup);
    await sendEmail(c.email, m.subject, m.text);
    return 'EMAIL';
  }
  if (want === 'TELEGRAM' && c.telegram_chat_id && tgEnabled()) {
    const raw = await createToken(c.id, 'ACTIVATE', ACTIVATION_TTL_H * 60, 'TELEGRAM');
    const m = activationMsg(c.lang, c.name, `${site}/account/activate?token=${raw}`, opts.product || null);
    await tg('sendMessage', { chat_id: c.telegram_chat_id, text: m.text, disable_web_page_preview: true });
    return 'TELEGRAM';
  }
  return null;
}

export async function sendReset(customerId: number) {
  const c = await one<{ id: number; email: string; name: string; status: string; telegram_chat_id: string | null; lang: string }>(
    'SELECT id, email, name, status, telegram_chat_id, lang FROM customers WHERE id = $1', [customerId]);
  if (!c || c.status === 'DISABLED') return [];
  const site = await siteUrl(); const sent: string[] = [];
  if (c.status === 'PENDING') { const ch = await sendActivation(c.id); return ch ? [ch] : []; }
  if (emailEnabled()) {
    const raw = await createToken(c.id, 'RESET', RESET_TTL_MIN, 'EMAIL');
    const m = resetMsg(c.lang, c.name, `${site}/account/reset?token=${raw}`);
    await sendEmail(c.email, m.subject, m.text).then(() => sent.push('EMAIL')).catch((e) => console.error('[reset email]', e.message));
  }
  if (c.telegram_chat_id && tgEnabled()) {
    const raw = await createToken(c.id, 'RESET', RESET_TTL_MIN, 'TELEGRAM');
    const m = resetMsg(c.lang, c.name, `${site}/account/reset?token=${raw}`);
    await tg('sendMessage', { chat_id: c.telegram_chat_id, text: m.text, disable_web_page_preview: true }).then(() => sent.push('TELEGRAM')).catch((e) => console.error('[reset tg]', (e as Error).message));
  }
  return sent;
}

/**
 * Pas konfirmimit të pagesës: lidh blerjen me llogarinë e saktë. Idempotente (webhook-u mund të vijë disa herë).
 *  • porosi nga klient i kyçur → tashmë e lidhur.
 *  • email pa llogari → krijohet llogaria (PENDING) dhe dërgohet linku i aktivizimit.
 *  • email që i përket një llogarie ekzistuese, pa hyrje → NUK lidhet; pret hyrjen e pronarit (NEEDS_LOGIN).
 */
export async function fulfillOrder(orderId: number) {
  const o = await one<{ id: number; number: number; payment_status: string; customer_id: number | null; customer_email: string; customer_name: string;
    customer_telegram: string; delivery_method: string | null; customer_lang: string | null; telegram_chat_id: string | null; account_status: string | null; robot: string }>(
    `SELECT o.id, o.number, o.payment_status, o.customer_id, o.customer_email, o.customer_name, o.customer_telegram, o.delivery_method, o.customer_lang,
            o.telegram_chat_id, o.account_status, r.name AS robot FROM orders o JOIN robots r ON r.id = o.robot_id WHERE o.id = $1`, [orderId]);
  if (!o || o.payment_status !== 'PAID') return { state: 'not-paid' as const };
  if (o.customer_id) {
    if (o.account_status !== 'LINKED') await q(`UPDATE orders SET account_status = 'LINKED' WHERE id = $1`, [o.id]);
    return { state: 'linked' as const, customerId: o.customer_id };
  }
  const existing = await findCustomerByEmail(o.customer_email);
  if (existing) {
    // pagesa vetë nuk jep qasje në një llogari ekzistuese: duhet hyrja e pronarit
    if (o.account_status !== 'NEEDS_LOGIN') {
      await q(`UPDATE orders SET account_status = 'NEEDS_LOGIN' WHERE id = $1`, [o.id]);
      await logEvent(o.id, 'NOTE', 'Email-i i përket një llogarie ekzistuese: blerja pret që klienti të hyjë në llogari para se të lidhet dhe të dorëzohet.', null);
    }
    return { state: 'needs-login' as const };
  }
  const delivery = o.delivery_method === 'TELEGRAM' ? 'TELEGRAM' : 'EMAIL';
  const created = await one<{ id: number }>(
    `INSERT INTO customers (email, name, status, delivery_method, lang, telegram_chat_id, telegram_username, created_from_order)
     VALUES (lower($1), $2, 'PENDING', $3, $4, $5, $6, $7) ON CONFLICT ((lower(email))) DO NOTHING RETURNING id`,
    [o.customer_email.trim(), o.customer_name, delivery, o.customer_lang === 'sq' ? 'sq' : 'en', delivery === 'TELEGRAM' ? o.telegram_chat_id : null, o.customer_telegram, o.id]);
  if (!created) return fulfillOrder(orderId); // u krijua njëkohësisht nga një thirrje tjetër → provo përsëri si "ekzistuese"
  const linked = await one<{ id: number }>(`UPDATE orders SET customer_id = $2, account_status = 'LINKED' WHERE id = $1 AND customer_id IS NULL RETURNING id`, [o.id, created.id]);
  if (!linked) return { state: 'linked' as const, customerId: created.id };
  await logEvent(o.id, 'NOTE', `Llogaria e klientit u krijua automatikisht pas pagesës (${o.customer_email}).`, null);
  let channel: string | null = null;
  try { channel = await sendActivation(created.id, { product: o.robot }); } catch (e) { console.error('[activation]', (e as Error).message); }
  await logEvent(o.id, 'NOTE', channel ? `Linku i aktivizimit të llogarisë u dërgua me ${channel === 'EMAIL' ? 'email' : 'Telegram'}.` : 'Linku i aktivizimit pret: klienti duhet të hapë botin e Telegramit, ose stafi e dërgon nga paneli → Klientët.', null);
  return { state: 'created' as const, customerId: created.id, channel };
}

/** Pas hyrjes/aktivizimit: lidh blerjet e paguara me të njëjtin email që prisnin pronarin. */
export async function claimPendingOrders(customerId: number) {
  // vetëm pasi pronësia e email-it është vërtetuar (link me email): përndryshe dikush mund të marrë blerjet e një email-i që nuk e kontrollon
  const c = await one<{ email: string }>('SELECT email FROM customers WHERE id = $1 AND status = $2 AND email_verified_at IS NOT NULL', [customerId, 'ACTIVE']);
  if (!c) return 0;
  const rows = await q<{ id: number }>(
    `UPDATE orders SET customer_id = $1, account_status = 'LINKED' WHERE customer_id IS NULL AND lower(customer_email) = lower($2) AND payment_status IN ('PAID','REFUNDED') RETURNING id`, [customerId, c.email]);
  for (const r of rows) await logEvent(r.id, 'NOTE', 'Blerja u lidh me llogarinë pasi klienti hyri dhe vërtetoi pronësinë.', null);
  return rows.length;
}

export async function telegramDeliveryAvailable() { return tgEnabled() && !!(await botUsername()); }

export async function sendVerifyEmail(customerId: number) {
  const c = await one<{ id: number; email: string; name: string; lang: string }>('SELECT id, email, name, lang FROM customers WHERE id = $1 AND status = $2', [customerId, 'ACTIVE']);
  if (!c || !emailEnabled()) return false;
  const raw = await createToken(c.id, 'VERIFY', 24 * 60, 'EMAIL');
  const link = `${await siteUrl()}/account/verify?token=${raw}`;
  const sq = c.lang === 'sq';
  await sendEmail(c.email, sq ? 'Vërteto email-in — 1% Albania' : 'Verify your email — 1% Albania',
    sq ? `Përshëndetje ${c.name},\n\nVërteto që ky email është i yti (linku vlen 24 orë):\n${link}\n\nTheonepercent · 1% Albania`
       : `Hello ${c.name},\n\nPlease confirm this email address belongs to you (the link is valid for 24 hours):\n${link}\n\nTheonepercent · 1% Albania`);
  return true;
}

/** Numri i blerjeve të paguara me të njëjtin email që presin lidhjen me këtë llogari. */
export async function unclaimedCount(email: string) {
  const r = await one<{ n: number }>(`SELECT count(*)::int AS n FROM orders WHERE customer_id IS NULL AND lower(customer_email) = lower($1) AND payment_status IN ('PAID','REFUNDED')`, [email]);
  return r?.n ?? 0;
}
