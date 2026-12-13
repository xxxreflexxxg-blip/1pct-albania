'use server';
// Veprimet e administratorit për programin e partnerëve. Vetëm pronari (OWNER). Çdo veprim regjistrohet në auditim.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { one, q, tx, txOne } from '@/lib/db';
import { requireOwner } from '@/lib/auth';
import { ConfigSchema, getConfig, publishConfig, RANKS, type AffConfig } from '@/lib/aff/config';
import { addFlag, adjustOrderBase, audit, createCommissions, ledgerMove, post, processMissed, recalcRanks, reconcile, recomputeRisk, releaseDue, syncOrder } from '@/lib/aff/engine';
import { transitionWithdrawal } from '@/lib/aff/wallet';
import { productViolations } from '@/lib/aff/profit';
import { whopReconcile } from '@/lib/aff/whop-recon';

const A = '/admin/affiliates';
const back = (path: string, qs: string) => redirect(`${path}${path.includes('?') ? '&' : '?'}${qs}`);
const str = (fd: FormData, k: string) => String(fd.get(k) || '').trim();
const reasonOf = (fd: FormData) => str(fd, 'reason').slice(0, 1000);
const pctToBps = (v: string) => Math.round(Number(v.replace(',', '.')) * 100);

export async function publishSettings(fd: FormData) {
  const s = await requireOwner();
  const reason = reasonOf(fd);
  if (reason.length < 5) back(`${A}?tab=settings`, 'err=reason');
  const cur = await getConfig();
  const num = (k: string) => Number(str(fd, k).replace(',', '.'));
  const products: AffConfig['products'] = {};
  for (const slug of fd.getAll('product_slug').map(String)) {
    const ov = str(fd, `p_${slug}_override`);
    products[slug] = { l1OverrideBps: ov === '' ? null : pctToBps(ov), repeatEligible: !!fd.get(`p_${slug}_repeat`), excluded: !!fd.get(`p_${slug}_excluded`) };
  }
  const next = {
    programEnabled: !!fd.get('programEnabled'),
    levels: { l1: { enabled: !!fd.get('l1_enabled') }, l2: { enabled: !!fd.get('l2_enabled'), rateBps: pctToBps(str(fd, 'l2_rate')) }, l3: { enabled: !!fd.get('l3_enabled'), rateBps: pctToBps(str(fd, 'l3_rate')) } },
    maxTotalBps: pctToBps(str(fd, 'max_total')),
    ranks: RANKS.map((r) => ({ rank: r, minQualified: Math.round(num(`r_${r}_q`)), minPersonalSales: Math.round(num(`r_${r}_p`)), rateBps: pctToBps(str(fd, `r_${r}_rate`)) })),
    qualificationDays: Math.round(num('qualificationDays')), pendingDays: Math.round(num('pendingDays')), reserveBps: pctToBps(str(fd, 'reserve')), reserveDays: Math.round(num('reserveDays')),
    minWithdrawalCents: Math.round(num('minWithdrawal') * 100), payoutWeekday: Math.round(num('payoutWeekday')), payoutTz: cur.payoutTz,
    attributionDays: Math.round(num('attributionDays')), taxBps: pctToBps(str(fd, 'tax')), products, leaderboardEnabled: !!fd.get('leaderboardEnabled'),
  };
  const parsed = ConfigSchema.safeParse(next);
  if (!parsed.success) back(`${A}?tab=settings`, `err=${encodeURIComponent(parsed.error.issues.map((i) => i.path.join('.') + ': ' + i.message).join('; ').slice(0, 300))}`);
  const viol = await productViolations(parsed.data!);
  if (viol.length) back(`${A}?tab=settings`, `err=${encodeURIComponent(viol.join(' · ').slice(0, 400))}`);
  const r = await publishConfig(parsed.data!, reason, s.uid);
  if (!r.ok) back(`${A}?tab=settings`, `err=${encodeURIComponent(r.errors.join(' · '))}`);
  await audit('CONFIG_PUBLISHED', { version: r.ok ? r.version : null, reason }, { userId: s.uid });
  revalidatePath(A);
  back(`${A}?tab=settings`, 'ok=published');
}

export async function saveCampaign(fd: FormData) {
  const s = await requireOwner();
  const name = str(fd, 'name').slice(0, 60), slug = str(fd, 'robot_slug') || null;
  const bonus = pctToBps(str(fd, 'bonus') || '0');
  const starts = new Date(str(fd, 'starts')), ends = new Date(str(fd, 'ends'));
  if (!name || isNaN(starts.getTime()) || isNaN(ends.getTime()) || ends <= starts || bonus < 0 || bonus > 1000) back(`${A}?tab=settings`, 'err=campaign');
  const cfg = await getConfig();
  const worst = Math.max(...cfg.ranks.map((r) => r.rateBps)) + bonus + cfg.levels.l2.rateBps + cfg.levels.l3.rateBps;
  if (worst > cfg.maxTotalBps) back(`${A}?tab=settings`, `err=${encodeURIComponent(`Fushata do të kalonte kufirin ${cfg.maxTotalBps / 100}% (${worst / 100}%).`)}`);
  await q('INSERT INTO aff_campaigns (name, robot_slug, bonus_bps, starts_at, ends_at) VALUES ($1,$2,$3,$4,$5)', [name, slug, bonus, starts.toISOString(), ends.toISOString()]);
  await audit('CAMPAIGN_CREATED', { name, slug, bonus }, { userId: s.uid });
  back(`${A}?tab=settings`, 'ok=campaign');
}
export async function toggleCampaign(fd: FormData) {
  const s = await requireOwner();
  await q('UPDATE aff_campaigns SET active = NOT active WHERE id = $1', [Number(fd.get('id'))]);
  await audit('CAMPAIGN_TOGGLED', { id: Number(fd.get('id')) }, { userId: s.uid });
  back(`${A}?tab=settings`, 'ok=campaign');
}

export async function setAffStatus(fd: FormData) {
  const s = await requireOwner();
  const id = Number(fd.get('id')), status = str(fd, 'status'), reason = reasonOf(fd);
  if (!['ACTIVE', 'UNDER_REVIEW', 'SUSPENDED'].includes(status) || reason.length < 5) back(`${A}/${id}`, 'err=reason');
  await q('UPDATE affiliates SET status = $2 WHERE id = $1', [id, status]);
  await audit('STATUS_CHANGED', { status, reason }, { affiliateId: id, userId: s.uid });
  back(`${A}/${id}`, 'ok=status');
}

/** Korrigjim i sponsorit: vetëm me arsye të dokumentuar; parandalon vetë-sponsorizimin dhe ciklet. */
export async function correctSponsor(fd: FormData) {
  const s = await requireOwner();
  const id = Number(fd.get('id')), reason = reasonOf(fd);
  const raw = str(fd, 'sponsor');
  const to = raw ? Number(raw) : null;
  if (reason.length < 10) back(`${A}/${id}`, 'err=reason');
  if (to === id) back(`${A}/${id}`, 'err=self');
  if (to) {
    const ex = await one('SELECT 1 FROM affiliates WHERE id = $1', [to]); if (!ex) back(`${A}/${id}`, 'err=nosponsor');
    const cyc = await one<{ ok: boolean }>(`WITH RECURSIVE d AS (SELECT id FROM affiliates WHERE sponsor_id = $1 UNION ALL SELECT a.id FROM affiliates a JOIN d ON a.sponsor_id = d.id) SELECT EXISTS (SELECT 1 FROM d WHERE id = $2) AS ok`, [id, to]);
    if (cyc?.ok) back(`${A}/${id}`, 'err=cycle');
  }
  const old = await one<{ sponsor_id: number | null }>('SELECT sponsor_id FROM affiliates WHERE id = $1', [id]);
  await tx(async (t) => {
    await t.query(`WITH c AS (SELECT set_config('gg.sponsor_correction', 'on', true) AS x) UPDATE affiliates SET sponsor_id = $2, sponsor_source = 'ADMIN_CORRECTION' FROM c WHERE affiliates.id = $1`, [id, to]);
    await audit('SPONSOR_CORRECTED', { from: old?.sponsor_id ?? null, to, reason, note: 'Prospective only: past commissions unchanged' }, { affiliateId: id, userId: s.uid }, t);
  });
  back(`${A}/${id}`, 'ok=sponsor');
}

export async function reviewFlag(fd: FormData) {
  const s = await requireOwner();
  const id = Number(fd.get('id')), decision = str(fd, 'decision'), resolution = reasonOf(fd);
  if (!['CONFIRMED', 'DISMISSED'].includes(decision) || resolution.length < 3) back(str(fd, 'back') || `${A}?tab=fraud`, 'err=reason');
  const f = await one<{ affiliate_id: number | null }>(`UPDATE aff_risk_flags SET status = $2, resolution = $3, reviewed_by = $4, reviewed_at = now() WHERE id = $1 RETURNING affiliate_id`, [id, decision, resolution, s.uid]);
  if (f?.affiliate_id) { await recomputeRisk(f.affiliate_id); await audit('FLAG_REVIEWED', { flag: id, decision, resolution }, { affiliateId: f.affiliate_id, userId: s.uid }); }
  back(str(fd, 'back') || `${A}?tab=fraud`, 'ok=flag');
}
export async function manualFlag(fd: FormData) {
  const s = await requireOwner();
  const id = Number(fd.get('id')), points = Math.max(0, Math.min(100, Number(fd.get('points')) || 0)), reason = reasonOf(fd);
  if (reason.length < 5) back(`${A}/${id}`, 'err=reason');
  await addFlag(id, 'MANUAL_INVESTIGATION', points, { note: reason, by: s.uid });
  await audit('FLAG_ADDED', { points, reason }, { affiliateId: id, userId: s.uid });
  back(`${A}/${id}`, 'ok=flag');
}

export async function kycDecision(fd: FormData) {
  const s = await requireOwner();
  const id = Number(fd.get('id')), decision = str(fd, 'decision'), note = reasonOf(fd) || null;
  if (!['VERIFIED', 'REJECTED'].includes(decision)) back(`${A}/${id}`, 'err=decision');
  if (decision === 'REJECTED' && !note) back(`${A}/${id}`, 'err=reason');
  await q('UPDATE affiliates SET kyc_status = $2, kyc_note = $3, kyc_reviewed_by = $4, kyc_reviewed_at = now() WHERE id = $1', [id, decision, note, s.uid]);
  await audit('KYC_' + decision, { note }, { affiliateId: id, userId: s.uid });
  back(`${A}/${id}`, 'ok=kyc');
}

export async function appealDecision(fd: FormData) {
  const s = await requireOwner();
  const id = Number(fd.get('id')), decision = str(fd, 'decision'), response = reasonOf(fd);
  if (!['ACCEPTED', 'REJECTED'].includes(decision) || response.length < 3) back(`${A}?tab=fraud`, 'err=reason');
  const a = await one<{ affiliate_id: number }>('UPDATE aff_appeals SET status = $2, response = $3, reviewed_by = $4, reviewed_at = now() WHERE id = $1 RETURNING affiliate_id', [id, decision, response, s.uid]);
  if (a) await audit('APPEAL_' + decision, { appeal: id, response }, { affiliateId: a.affiliate_id, userId: s.uid });
  back(`${A}?tab=fraud`, 'ok=appeal');
}

export async function withdrawalAction(fd: FormData) {
  const s = await requireOwner();
  const id = Number(fd.get('id')), to = str(fd, 'to') as Parameters<typeof transitionWithdrawal>[1];
  let proof: Buffer | null = null, mime: string | null = null;
  const f = fd.get('proof');
  if (f instanceof File && f.size > 0) {
    if (f.size > 5 * 1024 * 1024) back(`${A}?tab=withdrawals`, 'err=proof');
    proof = Buffer.from(await f.arrayBuffer());
    const h = proof.subarray(0, 4);
    mime = h[0] === 0xff && h[1] === 0xd8 ? 'image/jpeg' : h.toString('hex') === '89504e47' ? 'image/png' : h.toString() === '%PDF' ? 'application/pdf' : null;
    if (!mime) back(`${A}?tab=withdrawals`, 'err=proof');
  }
  const r = await transitionWithdrawal(id, to, { userId: s.uid, reason: reasonOf(fd) || null, payoutRef: str(fd, 'ref') || null, proof, proofMime: mime });
  back(`${A}?tab=withdrawals`, r.ok ? `ok=${to}` : `err=${r.error}`);
}

/** Komisione "në shqyrtim": aprovim (kalon në pritje normale) ose anulim. */
export async function heldCommission(fd: FormData) {
  const s = await requireOwner();
  const id = Number(fd.get('id')), decision = str(fd, 'decision'), reason = reasonOf(fd) || 'Vendim administrativ';
  await tx(async (t) => {
    const c = await txOne<{ id: number; affiliate_id: number; status: string; amount_cents: number }>(t, 'SELECT id, affiliate_id, status, amount_cents FROM aff_commissions WHERE id = $1 FOR UPDATE', [id]);
    if (!c || c.status !== 'UNDER_REVIEW') return;
    if (decision === 'approve') {
      await t.query(`UPDATE aff_commissions SET status = 'PENDING' WHERE id = $1`, [id]);
      await t.query(`INSERT INTO aff_commission_events (commission_id, from_status, to_status, reason, user_id) VALUES ($1,'UNDER_REVIEW','PENDING',$2,$3)`, [id, reason, s.uid]);
    } else {
      await post(t, `Anulim pas shqyrtimit · ${reason}`, ledgerMove(c.affiliate_id, 'pending', 'co:commission_expense', c.amount_cents, c.id));
      await t.query(`UPDATE aff_commissions SET status = 'CANCELLED' WHERE id = $1`, [id]);
      await t.query(`INSERT INTO aff_commission_events (commission_id, from_status, to_status, amount_cents, reason, user_id) VALUES ($1,'UNDER_REVIEW','CANCELLED',$2,$3,$4)`, [id, -c.amount_cents, reason, s.uid]);
    }
    await audit('COMMISSION_' + decision.toUpperCase(), { id, reason }, { affiliateId: c.affiliate_id, userId: s.uid }, t);
  });
  back(`${A}?tab=commissions`, 'ok=commission');
}

/** Porosi me atribuim të pasigurt (shqyrtim manual): aprovo → komisionet krijohen; refuzo → asnjë komision. */
export async function reviewOrder(fd: FormData) {
  const s = await requireOwner();
  const id = Number(fd.get('id')), decision = str(fd, 'decision'), reason = reasonOf(fd);
  if (reason.length < 5) back(`${A}?tab=commissions`, 'err=reason');
  if (decision === 'approve') {
    await q(`UPDATE orders SET aff_status = 'ATTRIBUTED', aff_note = $2 WHERE id = $1 AND aff_status = 'REVIEW'`, [id, 'Aprovuar: ' + reason]);
    await createCommissions(id);
  } else await q(`UPDATE orders SET aff_status = 'EXCLUDED', aff_note = $2 WHERE id = $1 AND aff_status = 'REVIEW'`, [id, 'Refuzuar: ' + reason]);
  await audit('ORDER_ATTRIBUTION_' + decision.toUpperCase(), { order: id, reason }, { userId: s.uid });
  back(`${A}?tab=commissions`, 'ok=order');
}
export async function adjustOrder(fd: FormData) {
  const s = await requireOwner();
  const id = Number(fd.get('id')), reason = reasonOf(fd);
  const cents = Math.round(Number(str(fd, 'amount').replace(',', '.')) * 100);
  if (reason.length < 5 || !Number.isInteger(cents) || cents < 0) back(`${A}?tab=commissions`, 'err=reason');
  const o = await one<{ amount_cents: number }>('SELECT amount_cents FROM orders WHERE id = $1', [id]);
  if (!o || cents > o.amount_cents) back(`${A}?tab=commissions`, 'err=amount');
  await adjustOrderBase(id, cents, reason, s.uid);
  back(`${A}?tab=commissions`, 'ok=adjusted');
}
export async function resyncOrder(fd: FormData) {
  const s = await requireOwner();
  await syncOrder(Number(fd.get('id')), 'Sinkronizim manual', s.uid);
  back(`${A}?tab=commissions`, 'ok=synced');
}

export async function runJobs(fd: FormData) {
  await requireOwner();
  const which = str(fd, 'job');
  let out = '';
  if (which === 'release') { const r = await releaseDue(); out = `released=${r.released}&reserves=${r.reserves}`; }
  if (which === 'ranks') { const r = await recalcRanks({ force: true }); out = `ranks=${r.changed}/${r.checked}`; }
  if (which === 'reconcile') { const r = await reconcile(); const w = await whopReconcile().catch((e) => ({ ok: false, findings: [{ kind: 'WHOP_API', detail: (e as Error).message }] })); await processMissed(); out = `recon=${r.findings.length + w.findings.length}`; }
  back(`${A}?tab=${str(fd, 'tab') || 'overview'}`, `ok=job&${out}`);
}

export async function saveCosts(fd: FormData) {
  const s = await requireOwner();
  const rid = Number(fd.get('robot_id'));
  const c = (k: string) => Math.round(Number(str(fd, k).replace(',', '.') || '0') * 100);
  const b = (k: string) => pctToBps(str(fd, k) || '0');
  const v = [b('fee_pct'), c('fee_fixed'), c('install'), c('support'), c('license'), b('tax_pct'), c('other'), b('min_margin')];
  if (v.some((x) => !Number.isFinite(x) || x < 0)) back(`${A}?tab=profit`, 'err=amount');
  await q(`INSERT INTO robot_costs (robot_id, processing_fee_bps, processing_fixed_cents, install_cents, support_cents, license_cents, tax_bps, other_cents, min_margin_bps, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now()) ON CONFLICT (robot_id) DO UPDATE SET processing_fee_bps = $2, processing_fixed_cents = $3, install_cents = $4, support_cents = $5,
           license_cents = $6, tax_bps = $7, other_cents = $8, min_margin_bps = $9, updated_at = now()`, [rid, ...v]);
  await audit('COSTS_UPDATED', { robot: rid, values: v }, { userId: s.uid });
  back(`${A}?tab=profit`, 'ok=costs');
}

export async function saveMaterial(fd: FormData) {
  const s = await requireOwner();
  const kind = str(fd, 'kind'), title = str(fd, 'title').slice(0, 120), body = str(fd, 'body').slice(0, 5000) || null, url = str(fd, 'url').slice(0, 500) || null, lang = ['en', 'sq', 'all'].includes(str(fd, 'lang')) ? str(fd, 'lang') : 'en';
  if (!title || (!body && !url) || (url && !/^(\/|https:\/\/)/.test(url))) back(`${A}?tab=materials`, 'err=material');
  await q('INSERT INTO aff_materials (kind, title, body, url, lang) VALUES ($1,$2,$3,$4,$5)', [kind, title, body, url, lang]);
  await audit('MATERIAL_ADDED', { kind, title }, { userId: s.uid });
  back(`${A}?tab=materials`, 'ok=material');
}
export async function toggleMaterial(fd: FormData) {
  await requireOwner();
  await q('UPDATE aff_materials SET active = NOT active WHERE id = $1', [Number(fd.get('id'))]);
  back(`${A}?tab=materials`, 'ok=material');
}

/** Heq pritjen 72-orëshe pas ndryshimit të detajeve të pagesës (p.sh. pasi partneri e konfirmon me telefon). Kërkon arsye. */
export async function liftPayoutHold(fd: FormData) {
  const s = await requireOwner();
  const id = Number(fd.get('id')), reason = reasonOf(fd);
  if (reason.length < 10) back(`${A}/${id}`, 'err=reason');
  await q('UPDATE affiliates SET payout_hold_until = NULL WHERE id = $1', [id]);
  await audit('PAYOUT_HOLD_LIFTED', { reason }, { affiliateId: id, userId: s.uid });
  back(`${A}/${id}`, 'ok=hold');
}
