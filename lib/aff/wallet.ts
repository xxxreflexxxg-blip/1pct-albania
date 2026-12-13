// Portofoli i partnerit: tërheqjet dhe detajet e pagesës. Çdo lëvizje bëhet në një transaksion atomik
// me bllokim të rreshtit të partnerit, që dy kërkesa njëkohësisht të mos shpenzojnë të njëjtat para.
import 'server-only';
import { one, q, tx, txOne } from '../db';
import { open, seal, hashId } from '../crypto-box';
import { getConfig } from './config';
import { addFlag, audit, balances, ledgerMove, post, pubId, CASH_ACCOUNT } from './engine';

export const PAYOUT_HOLD_HOURS = 72;

export function validatePayout(method: string, raw: string) {
  const v = raw.replace(/\s+/g, '').trim();
  if (method === 'USDT_TRC20') return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(v) ? { ok: true as const, value: v, masked: `TRC20 ${v.slice(0, 5)}…${v.slice(-5)}` } : { ok: false as const };
  if (method === 'IBAN') {
    const s = v.toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return { ok: false as const };
    const r = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
    let m = 0; for (const d of r) m = (m * 10 + Number(d)) % 97;
    return m === 1 ? { ok: true as const, value: s, masked: `IBAN ${s.slice(0, 4)} •••• ${s.slice(-4)}` } : { ok: false as const };
  }
  return { ok: false as const };
}

/** Ndryshimi i detajeve: kërkon 2FA (kontrollohet te veprimi), njofton me email, dhe bllokon tërheqjet për 72 orë. */
export async function setPayout(affId: number, method: 'USDT_TRC20' | 'IBAN', value: string, masked: string) {
  const hash = hashId('payout:' + value);
  const shared = await one<{ id: number }>('SELECT id FROM affiliates WHERE payout_hash = $1 AND id <> $2 LIMIT 1', [hash, affId]);
  await q(`UPDATE affiliates SET payout_method = $2, payout_details_enc = $3, payout_masked = $4, payout_hash = $5, payout_verified_at = now(),
           payout_hold_until = now() + make_interval(hours => $6) WHERE id = $1`, [affId, method, seal(value), masked, hash, PAYOUT_HOLD_HOURS]);
  await audit('PAYOUT_DETAILS_CHANGED', { method, masked }, { affiliateId: affId, actorAffiliate: affId });
  if (shared) { await addFlag(affId, 'SHARED_PAYOUT_DESTINATION', 40, { other: shared.id }); await addFlag(shared.id, 'SHARED_PAYOUT_DESTINATION', 40, { other: affId }); }
}

export type WithdrawCheck = { ok: boolean; reasons: string[]; available: number; min: number };
export async function withdrawEligibility(affId: number): Promise<WithdrawCheck> {
  const cfg = await getConfig();
  const a = await one<{ status: string; risk_score: number; kyc_status: string; totp_enabled_at: string | null; payout_verified_at: string | null; payout_hold_until: string | null; email_verified_at: string | null }>(
    `SELECT a.status, a.risk_score, a.kyc_status, a.totp_enabled_at, a.payout_verified_at, a.payout_hold_until, c.email_verified_at
       FROM affiliates a JOIN customers c ON c.id = a.customer_id WHERE a.id = $1`, [affId]);
  const b = await balances(affId);
  const reasons: string[] = [];
  if (!a) return { ok: false, reasons: ['NOT_FOUND'], available: 0, min: cfg.minWithdrawalCents };
  if (!a.email_verified_at) reasons.push('EMAIL');
  if (a.kyc_status !== 'VERIFIED') reasons.push('KYC');
  if (!a.totp_enabled_at) reasons.push('2FA');
  if (!a.payout_verified_at) reasons.push('PAYOUT');
  if (a.payout_hold_until && new Date(a.payout_hold_until) > new Date()) reasons.push('PAYOUT_HOLD');
  if (a.status !== 'ACTIVE' || a.risk_score >= 50) reasons.push('RESTRICTED');
  if (b.available < cfg.minWithdrawalCents) reasons.push('MIN');
  const open = await one('SELECT 1 FROM aff_withdrawals WHERE affiliate_id = $1 AND status IN (\'REQUESTED\',\'UNDER_REVIEW\',\'APPROVED\',\'PROCESSING\')', [affId]);
  if (open) reasons.push('OPEN_REQUEST');
  return { ok: reasons.length === 0, reasons, available: b.available, min: cfg.minWithdrawalCents };
}

export async function requestWithdrawal(affId: number, amountCents: number) {
  const cfg = await getConfig();
  if (!Number.isInteger(amountCents) || amountCents < cfg.minWithdrawalCents) return { ok: false as const, error: 'MIN' };
  const pre = await withdrawEligibility(affId);
  const blocking = pre.reasons.filter((r) => r !== 'MIN');
  if (blocking.length) return { ok: false as const, error: blocking[0] };
  try {
    return await tx(async (t) => {
      // bllokimi i rreshtit: kërkesat paralele presin njëra-tjetrën dhe e shohin bilancin e përditësuar
      const a = await txOne<{ id: number; payout_method: string; payout_details_enc: string; payout_masked: string }>(t,
        'SELECT id, payout_method, payout_details_enc, payout_masked FROM affiliates WHERE id = $1 FOR UPDATE', [affId]);
      if (!a) return { ok: false as const, error: 'NOT_FOUND' };
      const b = await balances(affId, t);
      if (b.available < amountCents) return { ok: false as const, error: 'BALANCE' };
      const w = await txOne<{ id: number; public_id: string }>(t,
        `INSERT INTO aff_withdrawals (public_id, affiliate_id, amount_cents, status, method, destination_masked, destination_enc) VALUES ($1,$2,$3,'REQUESTED',$4,$5,$6) RETURNING id, public_id`,
        [pubId('W'), affId, amountCents, a.payout_method, a.payout_masked, a.payout_details_enc]);
      await post(t, `Kërkesë tërheqjeje ${w!.public_id}`, ledgerMove(affId, 'available', 'processing', amountCents, null, w!.id));
      // shënim për historinë: komisionet më të vjetra të disponueshme (FIFO) kalojnë "në përpunim"
      await t.query(`WITH c AS (SELECT id, amount_cents - reserve_cents AS v, sum(amount_cents - reserve_cents) OVER (ORDER BY released_at, id) AS run
                        FROM aff_commissions WHERE affiliate_id = $1 AND status = 'AVAILABLE')
                     UPDATE aff_commissions SET status = 'PROCESSING' WHERE id IN (SELECT id FROM c WHERE run <= $2)`, [affId, amountCents]);
      await audit('WITHDRAWAL_REQUESTED', { id: w!.public_id, amountCents }, { affiliateId: affId, actorAffiliate: affId }, t);
      return { ok: true as const, id: w!.public_id };
    });
  } catch (e) {
    if (/aff_withdraw_open_uq|unique/i.test((e as Error).message)) return { ok: false as const, error: 'OPEN_REQUEST' };
    throw e;
  }
}

const OPEN = ['REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING'];
/** Veprimet e administratorit/partnerit mbi një tërheqje. */
export async function transitionWithdrawal(id: number, to: 'UNDER_REVIEW' | 'APPROVED' | 'PROCESSING' | 'COMPLETED' | 'REJECTED' | 'CANCELLED' | 'FAILED',
  o: { userId?: number | null; affiliateId?: number | null; reason?: string | null; payoutRef?: string | null; proof?: Buffer | null; proofMime?: string | null }) {
  return tx(async (t) => {
    const w = await txOne<{ id: number; public_id: string; affiliate_id: number; amount_cents: number; status: string }>(t, 'SELECT id, public_id, affiliate_id, amount_cents, status FROM aff_withdrawals WHERE id = $1 FOR UPDATE', [id]);
    if (!w) return { ok: false as const, error: 'NOT_FOUND' };
    if (o.affiliateId && (w.affiliate_id !== o.affiliateId || to !== 'CANCELLED' || w.status !== 'REQUESTED')) return { ok: false as const, error: 'FORBIDDEN' };
    const allowed: Record<string, string[]> = {
      REQUESTED: ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED'], UNDER_REVIEW: ['APPROVED', 'REJECTED'], APPROVED: ['PROCESSING', 'REJECTED', 'COMPLETED'],
      PROCESSING: ['COMPLETED', 'FAILED'],
    };
    if (!allowed[w.status]?.includes(to)) return { ok: false as const, error: 'STATE' };
    if (['REJECTED', 'FAILED'].includes(to) && !(o.reason || '').trim()) return { ok: false as const, error: 'REASON' };
    if (to === 'COMPLETED' && !(o.payoutRef || '').trim()) return { ok: false as const, error: 'REF' };
    if (to === 'COMPLETED') {
      await post(t, `Pagesë e kryer ${w.public_id}`, ledgerMove(w.affiliate_id, 'processing', 'withdrawn', w.amount_cents, null, w.id).concat(
        // dalja e parave nga kompania (për rakordimin e pagesave)
        [{ account: CASH_ACCOUNT, affiliateId: null, amount: -w.amount_cents, withdrawalId: w.id }, { account: 'co:payouts_settled', affiliateId: null, amount: w.amount_cents, withdrawalId: w.id }]));
      await t.query(`UPDATE aff_commissions SET status = 'PAID' WHERE affiliate_id = $1 AND status = 'PROCESSING'`, [w.affiliate_id]);
    }
    if (['REJECTED', 'CANCELLED', 'FAILED'].includes(to)) {
      await post(t, `Tërheqje e pakryer ${w.public_id} (${to})`, ledgerMove(w.affiliate_id, 'processing', 'available', w.amount_cents, null, w.id));
      await t.query(`UPDATE aff_commissions SET status = 'AVAILABLE' WHERE affiliate_id = $1 AND status = 'PROCESSING'`, [w.affiliate_id]);
    }
    await t.query(`UPDATE aff_withdrawals SET status = $2, reviewed_by = COALESCE($3, reviewed_by), reason = COALESCE($4, reason), payout_ref = COALESCE($5, payout_ref),
        proof = COALESCE($6, proof), proof_mime = COALESCE($7, proof_mime), updated_at = now(), completed_at = CASE WHEN $2 = 'COMPLETED' THEN now() ELSE completed_at END WHERE id = $1`,
      [w.id, to, o.userId ?? null, o.reason ?? null, o.payoutRef ?? null, o.proof ?? null, o.proofMime ?? null]);
    await audit(`WITHDRAWAL_${to}`, { id: w.public_id, reason: o.reason ?? null, ref: o.payoutRef ?? null }, { affiliateId: w.affiliate_id, userId: o.userId ?? null, actorAffiliate: o.affiliateId ?? null }, t);
    return { ok: true as const };
  });
}
export const isOpenWithdrawal = (s: string) => OPEN.includes(s);
export const revealDestination = (enc: string) => open(enc);
