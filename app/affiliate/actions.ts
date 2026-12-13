'use server';
// Veprimet e partnerit. Çdo veprim kontrollon sesionin në server; partneri nuk mund të ndryshojë kurrë
// përqindjet, rangun, bilancet, sponsorin, verifikimin, rrezikun ose aprovimin e tërheqjeve.
import { headers, cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { one, q } from '@/lib/db';
import { getCustomer } from '@/lib/customer-session';
import { hashId, open, seal } from '@/lib/crypto-box';
import { newSecret, verifyTotp } from '@/lib/totp';
import { emailEnabled, sendEmail } from '@/lib/terms-notify';
import { audit, registerAffiliate, setCustomCode } from '@/lib/aff/engine';
import { requestWithdrawal, setPayout, transitionWithdrawal, validatePayout } from '@/lib/aff/wallet';

const D = '/affiliate/dashboard';
const go = (tab: string, qs: string) => redirect(`${D}?tab=${tab}&${qs}`);

async function me() {
  const c = await getCustomer();
  if (!c) redirect('/account/login?next=/affiliate/dashboard');
  const a = await one<{ id: number; status: string; totp_secret_enc: string | null; totp_enabled_at: string | null }>('SELECT id, status, totp_secret_enc, totp_enabled_at FROM affiliates WHERE customer_id = $1', [c!.id]);
  if (!a) redirect('/affiliate/join');
  return { c: c!, a: a! };
}
async function rate(key: string, n: number) {
  const ip = ((await headers()).get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  const r = await one<{ n: number }>(`SELECT count(*)::int AS n FROM login_attempts WHERE email = $1 AND NOT ok AND created_at > now() - interval '15 minutes'`, [key]);
  if ((r?.n ?? 0) >= n) return false;
  await q('INSERT INTO login_attempts (ip, email, ok) VALUES ($1,$2,false)', [ip, key]);
  return true;
}
const totpOk = (a: { totp_secret_enc: string | null; totp_enabled_at: string | null }, code: string) => !!a.totp_enabled_at && !!a.totp_secret_enc && verifyTotp(open(a.totp_secret_enc), code);

export async function join(fd: FormData) {
  const c = await getCustomer();
  if (!c) redirect('/account/register?next=/affiliate/join');
  if (!fd.get('terms') || !fd.get('marketing')) redirect('/affiliate/join?err=terms');
  const name = String(fd.get('public_name') || '').trim();
  if (name.length < 2 || name.length > 30 || /@|https?:|www\./i.test(name)) redirect('/affiliate/join?err=name');
  const h = await headers();
  const ip = (h.get('x-forwarded-for') || '').split(',')[0].trim();
  const r = await registerAffiliate({ customerId: c!.id, publicName: name, visitorId: (await cookies()).get('gg_vid')?.value || null, ipHash: ip ? hashId('ip:' + ip) : null, ua: h.get('user-agent'), leaderboard: !!fd.get('leaderboard') });
  if (!r.ok) redirect(`/affiliate/join?err=${r.error.toLowerCase()}`);
  redirect(`${D}?welcome=1`);
}

export async function saveCode(fd: FormData) {
  const { a } = await me();
  const err = await setCustomCode(a.id, String(fd.get('code') || ''));
  go('links', err ? `err=${encodeURIComponent(err)}` : 'ok=code');
}

export async function saveProfile(fd: FormData) {
  const { a } = await me();
  const name = String(fd.get('public_name') || '').trim();
  if (name.length < 2 || name.length > 30 || /@|https?:|www\./i.test(name)) go('settings', 'err=name');
  await q('UPDATE affiliates SET public_name = $2, leaderboard_opt_in = $3 WHERE id = $1', [a.id, name, !!fd.get('leaderboard')]);
  await audit('PROFILE_UPDATED', { name, leaderboard: !!fd.get('leaderboard') }, { affiliateId: a.id, actorAffiliate: a.id });
  go('settings', 'ok=profile');
}

export async function start2fa() {
  const { a } = await me();
  if (a.totp_enabled_at) go('settings', 'err=2fa_on');
  await q('UPDATE affiliates SET totp_secret_enc = $2 WHERE id = $1', [a.id, seal(newSecret())]);
  go('settings', 'setup2fa=1#security');
}
export async function confirm2fa(fd: FormData) {
  const { a } = await me();
  if (!(await rate('2fa:' + a.id, 8))) go('settings', 'err=wait#security');
  const s = await one<{ totp_secret_enc: string | null }>('SELECT totp_secret_enc FROM affiliates WHERE id = $1', [a.id]);
  if (!s?.totp_secret_enc || !verifyTotp(open(s.totp_secret_enc), String(fd.get('code') || ''))) go('settings', 'setup2fa=1&err=code#security');
  await q('UPDATE affiliates SET totp_enabled_at = now() WHERE id = $1', [a.id]);
  await audit('2FA_ENABLED', {}, { affiliateId: a.id, actorAffiliate: a.id });
  go('settings', 'ok=2fa#security');
}
export async function disable2fa(fd: FormData) {
  const { a, c } = await me();
  if (!(await rate('2fa:' + a.id, 8))) go('settings', 'err=wait#security');
  if (!totpOk(a, String(fd.get('code') || ''))) go('settings', 'err=code#security');
  // pa 2FA nuk lejohen tërheqjet; pritje sigurie si te ndryshimi i detajeve të pagesës
  await q('UPDATE affiliates SET totp_enabled_at = NULL, totp_secret_enc = NULL, payout_hold_until = now() + interval \'72 hours\' WHERE id = $1', [a.id]);
  await audit('2FA_DISABLED', {}, { affiliateId: a.id, actorAffiliate: a.id });
  if (emailEnabled()) await sendEmail(c.email, 'Two-factor authentication disabled — 1% Albania', 'Two-factor authentication was disabled on your partner account. If this was not you, contact support immediately.').catch(() => {});
  go('settings', 'ok=2fa_off#security');
}

const MAX_DOC = 5 * 1024 * 1024;
export async function uploadKyc(fd: FormData) {
  const { a } = await me();
  const f = fd.get('doc');
  if (!(f instanceof File) || f.size === 0 || f.size > MAX_DOC) go('settings', 'err=doc#kyc');
  const buf = Buffer.from(await (f as File).arrayBuffer());
  const head = buf.subarray(0, 8);
  const mime = head[0] === 0xff && head[1] === 0xd8 ? 'image/jpeg' : head.subarray(0, 4).toString('hex') === '89504e47' ? 'image/png' : head.subarray(0, 4).toString() === '%PDF' ? 'application/pdf' : null;
  if (!mime) go('settings', 'err=doc#kyc');
  const cur = await one<{ kyc_status: string }>('SELECT kyc_status FROM affiliates WHERE id = $1', [a.id]);
  if (cur?.kyc_status === 'VERIFIED') go('settings', 'err=kyc_done#kyc');
  await q('INSERT INTO aff_kyc_docs (affiliate_id, data_enc, mime) VALUES ($1,$2,$3)', [a.id, seal(buf), mime]);
  await q(`UPDATE affiliates SET kyc_status = 'PENDING', kyc_note = NULL WHERE id = $1`, [a.id]);
  await audit('KYC_SUBMITTED', { mime, size: buf.length }, { affiliateId: a.id, actorAffiliate: a.id });
  go('settings', 'ok=kyc#kyc');
}

export async function savePayout(fd: FormData) {
  const { a, c } = await me();
  if (!(await rate('pay:' + a.id, 6))) go('settings', 'err=wait#payout');
  if (!totpOk(a, String(fd.get('code') || ''))) go('settings', 'err=code#payout');
  const method = String(fd.get('method')) === 'IBAN' ? 'IBAN' : 'USDT_TRC20';
  const v = validatePayout(method, String(fd.get('value') || ''));
  if (!v.ok) go('settings', 'err=payout#payout');
  await setPayout(a.id, method, v.value!, v.masked!);
  if (emailEnabled()) await sendEmail(c.email, 'Payout details changed — 1% Albania',
    `Your partner payout destination was changed to ${v.masked}. Withdrawals are paused for 72 hours for your security.\n\nIf this was not you, contact support immediately.`).catch(() => {});
  go('settings', 'ok=payout#payout');
}

export async function withdraw(fd: FormData) {
  const { a } = await me();
  if (!(await rate('wd:' + a.id, 6))) go('withdrawals', 'err=wait');
  if (!totpOk(a, String(fd.get('code') || ''))) go('withdrawals', 'err=code');
  const cents = Math.round(Number(String(fd.get('amount') || '').replace(',', '.')) * 100);
  const r = await requestWithdrawal(a.id, cents);
  go('withdrawals', r.ok ? `ok=${r.id}` : `err=${r.error}`);
}
export async function cancelWithdrawal(fd: FormData) {
  const { a } = await me();
  const w = await one<{ id: number }>('SELECT id FROM aff_withdrawals WHERE public_id = $1 AND affiliate_id = $2', [String(fd.get('id') || ''), a.id]);
  if (!w) go('withdrawals', 'err=STATE');
  const r = await transitionWithdrawal(w!.id, 'CANCELLED', { affiliateId: a.id });
  go('withdrawals', r.ok ? 'ok=cancelled' : `err=${r.error}`);
}

export async function appeal(fd: FormData) {
  const { a } = await me();
  const msg = String(fd.get('message') || '').trim().slice(0, 3000);
  if (msg.length < 10) go('support', 'err=short');
  const open = await one('SELECT 1 FROM aff_appeals WHERE affiliate_id = $1 AND status = $2', [a.id, 'OPEN']);
  if (open) go('support', 'err=open');
  await q('INSERT INTO aff_appeals (affiliate_id, message) VALUES ($1,$2)', [a.id, msg]);
  await audit('APPEAL_SUBMITTED', {}, { affiliateId: a.id, actorAffiliate: a.id });
  go('support', 'ok=appeal');
}
