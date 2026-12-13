// Motori i programit të partnerëve: kodet, sponsorizimi, atribuimi, komisionet në 3 nivele,
// libri kontabël me hyrje të dyfishta, sinkronizimi me rimbursimet/kontestimet dhe rangjet.
// Të gjitha shumat janë në cent (numra të plotë). Asnjë llogaritje nuk bëhet në shfletues.
import 'server-only';
import { randomBytes } from 'crypto';
import { one, q, tx, txOne, type Tx } from '../db';
import { REFUND_WINDOW_HOURS, refundCalc } from '../terms';
import { AFF_TERMS_VERSION, getConfig, rankFor, type AffConfig } from './config';
import { hashId } from '../crypto-box';

// ───────────────────────── ndihmëse ─────────────────────────
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // pa 0/O/1/I për të shmangur ngatërrimet
export function randCode(n = 8) { const b = randomBytes(n); let s = ''; for (const x of b) s += ALPH[x % ALPH.length]; return s; }
export const pubId = (p: string) => `${p}-${randCode(10)}`;
const acct = (affId: number, b: Bucket) => `aff:${affId}:${b}`;
type Bucket = 'pending' | 'available' | 'reserved' | 'frozen' | 'processing' | 'withdrawn';
const EXPENSE = 'co:commission_expense', CASH = 'co:payout_cash';

type Entry = { account: string; affiliateId?: number | null; amount: number; commissionId?: number | null; withdrawalId?: number | null };
/** Një lëvizje në libër: shuma e të gjitha rreshtave duhet të jetë 0. */
export async function post(t: Tx, memo: string, entries: Entry[]) {
  const nz = entries.filter((e) => e.amount !== 0);
  if (!nz.length) return null;
  if (nz.some((e) => !Number.isInteger(e.amount))) throw new Error('ledger: amounts must be integer cents');
  if (nz.reduce((s, e) => s + e.amount, 0) !== 0) throw new Error('ledger: unbalanced transaction');
  const txn = pubId('T');
  for (const e of nz)
    await t.query('INSERT INTO aff_ledger (txn_id, account, affiliate_id, amount_cents, commission_id, withdrawal_id, memo) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [txn, e.account, e.affiliateId ?? null, e.amount, e.commissionId ?? null, e.withdrawalId ?? null, memo]);
  return txn;
}
const move = (affId: number, from: Bucket | string, to: Bucket | string, amount: number, cid?: number | null, wid?: number | null): Entry[] => [
  { account: from.includes(':') ? from : acct(affId, from as Bucket), affiliateId: from.includes(':') ? null : affId, amount: -amount, commissionId: cid, withdrawalId: wid },
  { account: to.includes(':') ? to : acct(affId, to as Bucket), affiliateId: to.includes(':') ? null : affId, amount, commissionId: cid, withdrawalId: wid },
];

export type Balances = Record<Bucket, number>;
export async function balances(affId: number, t?: Tx): Promise<Balances> {
  const sql = `SELECT account, COALESCE(sum(amount_cents),0)::int AS s FROM aff_ledger WHERE affiliate_id = $1 GROUP BY account`;
  const rows = (t ? await t.query(sql, [affId]) : await q(sql, [affId])) as { account: string; s: number }[];
  const b: Balances = { pending: 0, available: 0, reserved: 0, frozen: 0, processing: 0, withdrawn: 0 };
  for (const r of rows) { const k = r.account.split(':')[2] as Bucket; if (k in b) b[k] = Number(r.s); }
  return b;
}
/** Shumat e një komisioni sipas "kovës" ku ndodhen tani. */
async function commBuckets(t: Tx, cid: number) {
  const rows = (await t.query(`SELECT account, COALESCE(sum(amount_cents),0)::int AS s FROM aff_ledger WHERE commission_id = $1 AND affiliate_id IS NOT NULL GROUP BY account`, [cid])) as { account: string; s: number }[];
  const b: Record<string, number> = {};
  for (const r of rows) b[r.account.split(':')[2]] = Number(r.s);
  return b;
}
async function event(t: Tx, cid: number, from: string | null, to: string, reason: string, amount: number | null = null, userId: number | null = null) {
  await t.query('INSERT INTO aff_commission_events (commission_id, from_status, to_status, amount_cents, reason, user_id) VALUES ($1,$2,$3,$4,$5,$6)', [cid, from, to, amount, reason, userId]);
}
export async function audit(action: string, detail: Record<string, unknown>, o: { affiliateId?: number | null; userId?: number | null; actorAffiliate?: number | null } = {}, t?: Tx) {
  const sql = 'INSERT INTO aff_audit (affiliate_id, actor_user, actor_affiliate, action, detail) VALUES ($1,$2,$3,$4,$5::text::jsonb)';
  const p = [o.affiliateId ?? null, o.userId ?? null, o.actorAffiliate ?? null, action, JSON.stringify(detail)];
  if (t) await t.query(sql, p); else await q(sql, p);
}

// ───────────────────────── rreziku ─────────────────────────
export async function addFlag(affId: number | null, signal: string, points: number, evidence: Record<string, unknown> = {}, orderId: number | null = null, t?: Tx) {
  const sql = 'INSERT INTO aff_risk_flags (affiliate_id, order_id, signal, points, evidence) VALUES ($1,$2,$3,$4,$5::text::jsonb)';
  const p = [affId, orderId, signal, points, JSON.stringify(evidence)];
  if (t) await t.query(sql, p); else await q(sql, p);
  if (affId) await recomputeRisk(affId, t);
}
/** Pikët nga sinjale të pavarura (të hapura ose të konfirmuara), maks. 100. Nuk ndalohet askush automatikisht. */
export async function recomputeRisk(affId: number, t?: Tx) {
  const run = async (s: string, p: unknown[]) => (t ? t.query(s, p) : q(s, p));
  const r = (await run(`SELECT COALESCE(sum(points),0)::int AS s FROM aff_risk_flags WHERE affiliate_id = $1 AND status IN ('OPEN','CONFIRMED')`, [affId]))[0] as { s: number };
  const score = Math.min(100, Number(r.s));
  // 80+ → hetim manual (statusi "nën shqyrtim"); asnjëherë pezullim automatik
  await run(`UPDATE affiliates SET risk_score = $2, status = CASE WHEN $2 >= 80 AND status = 'ACTIVE' THEN 'UNDER_REVIEW' ELSE status END WHERE id = $1`, [affId, score]);
  return score;
}
export const riskBand = (s: number) => (s >= 80 ? 'INVESTIGATION' : s >= 50 ? 'HOLD' : s >= 25 ? 'VERIFY' : 'NORMAL');

const DISPOSABLE = ['mailinator.com', 'guerrillamail.com', '10minutemail.com', 'tempmail.com', 'temp-mail.org', 'yopmail.com', 'trashmail.com', 'getnada.com', 'sharklasers.com', 'dispostable.com', 'maildrop.cc', 'throwawaymail.com', 'fakeinbox.com'];

// ───────────────────────── kodet ─────────────────────────
const RESERVED = ['ADMIN', 'ADMINISTRATOR', 'SUPPORT', 'OFFICIAL', 'STAFF', 'TEAM', 'HELP', 'THEONEPERCENT', 'ONEPERCENT', '1PERCENT', 'ONEGG', 'GGBOT', 'WHOP', 'TELEGRAM', 'MODERATOR', 'OWNER', 'REFUND', 'SECURITY', 'ALBANIA1', 'API', 'ROOT', 'SYSTEM', 'NULL'];
const BRAND = ['THEONEPERCENT', 'ONEPERCENT', '1PERCENT', 'GGBOT', 'ONEGGBOT', 'OFFICIAL', 'ADMIN', 'SUPPORT'];
export function codeProblem(raw: string) {
  const c = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,16}$/.test(c)) return 'Use 4–16 letters or digits.';
  if (RESERVED.includes(c) || BRAND.some((b) => c.includes(b))) return 'This code is reserved.';
  if (/^(.)\1+$/.test(c)) return 'Choose a more distinctive code.';
  return null;
}
export async function resolveCode(code: string) {
  return one<{ id: number; status: string; customer_id: number }>(
    `SELECT a.id, a.status, a.customer_id FROM aff_codes c JOIN affiliates a ON a.id = c.affiliate_id WHERE c.code = upper($1)`, [String(code || '').trim()]);
}

// ───────────────────────── regjistrimi ─────────────────────────
export async function sponsorForCustomer(customerId: number, visitorId: string | null) {
  // atribuimi i lidhur me llogarinë ka përparësi; përndryshe ai i shfletuesit (cookie), nëse është ende i vlefshëm
  return one<{ affiliate_id: number; source: string }>(
    `SELECT a.affiliate_id, CASE WHEN a.customer_id IS NOT NULL THEN 'ACCOUNT' ELSE 'LINK' END AS source
       FROM aff_attributions a JOIN affiliates s ON s.id = a.affiliate_id
      WHERE (a.customer_id = $1 OR ($2::text IS NOT NULL AND a.visitor_id = $2)) AND a.expires_at > now() AND s.status <> 'SUSPENDED'
        AND s.customer_id <> $1
      ORDER BY (a.customer_id = $1) DESC, a.first_at ASC LIMIT 1`, [customerId, visitorId]);
}

export async function registerAffiliate(o: { customerId: number; publicName: string; visitorId: string | null; ipHash: string | null; ua: string | null; leaderboard: boolean }) {
  const c = await one<{ id: number; email: string; status: string; email_verified_at: string | null }>('SELECT id, email, status, email_verified_at FROM customers WHERE id = $1', [o.customerId]);
  if (!c || c.status !== 'ACTIVE') return { ok: false as const, error: 'ACCOUNT' };
  if (!c.email_verified_at) return { ok: false as const, error: 'VERIFY_EMAIL' };
  const exists = await one<{ id: number }>('SELECT id FROM affiliates WHERE customer_id = $1', [o.customerId]);
  if (exists) return { ok: true as const, id: exists.id, existing: true };
  const cfg = await getConfig();
  if (!cfg.programEnabled) return { ok: false as const, error: 'CLOSED' };
  const name = o.publicName.trim().replace(/\s+/g, ' ').slice(0, 30);
  const sp = await sponsorForCustomer(o.customerId, o.visitorId);
  const r = await tx(async (t) => {
    let code = randCode(8);
    for (let i = 0; i < 5 && (await txOne(t, 'SELECT 1 FROM aff_codes WHERE code = $1', [code])); i++) code = randCode(8);
    const a = await txOne<{ id: number }>(t,
      `INSERT INTO affiliates (customer_id, code, public_name, sponsor_id, sponsor_source, terms_version, terms_accepted_at, marketing_accepted_at, reg_ip_hash, reg_ua, leaderboard_opt_in, rank_rate_bps)
       VALUES ($1,$2,$3,$4,$5,$6,now(),now(),$7,$8,$9,$10) ON CONFLICT (customer_id) DO NOTHING RETURNING id`,
      [o.customerId, code, name, sp?.affiliate_id ?? null, sp?.source ?? null, AFF_TERMS_VERSION, o.ipHash, (o.ua || '').slice(0, 300), o.leaderboard, cfg.ranks[0].rateBps]);
    if (!a) return null;
    await t.query(`INSERT INTO aff_codes (code, affiliate_id, kind) VALUES ($1,$2,'DEFAULT')`, [code, a.id]);
    await t.query(`INSERT INTO aff_rank_history (affiliate_id, from_rank, to_rank, rate_bps, qualified_directs, personal_sales, basis) VALUES ($1,NULL,'BRONZE',$2,0,0,'Registration')`, [a.id, cfg.ranks[0].rateBps]);
    await audit('REGISTERED', { sponsor: sp?.affiliate_id ?? null, source: sp?.source ?? null, terms: AFF_TERMS_VERSION }, { affiliateId: a.id, actorAffiliate: a.id }, t);
    return a.id;
  });
  if (!r) { const e = await one<{ id: number }>('SELECT id FROM affiliates WHERE customer_id = $1', [o.customerId]); return { ok: true as const, id: e!.id, existing: true }; }
  // sinjalet e rrezikut (asnjë prej tyre vetëm nuk bllokon)
  const domain = c.email.split('@')[1]?.toLowerCase() || '';
  if (DISPOSABLE.includes(domain)) await addFlag(r, 'DISPOSABLE_EMAIL', 15, { domain });
  if (o.ipHash) {
    if (sp) { const s = await one<{ reg_ip_hash: string | null; created_at: string }>('SELECT reg_ip_hash, created_at FROM affiliates WHERE id = $1', [sp.affiliate_id]);
      if (s?.reg_ip_hash && s.reg_ip_hash === o.ipHash) await addFlag(r, 'SAME_IP_AS_SPONSOR', 20, { sponsor: sp.affiliate_id });
      if (s && Date.now() - new Date(s.created_at).getTime() < 10 * 60_000) await addFlag(r, 'SPONSOR_JUST_CREATED', 10, { sponsor: sp.affiliate_id }); }
    const burst = await one<{ n: number }>(`SELECT count(*)::int AS n FROM affiliates WHERE reg_ip_hash = $1 AND id <> $2 AND created_at > now() - interval '24 hours'`, [o.ipHash, r]);
    if ((burst?.n ?? 0) >= 3) await addFlag(r, 'COORDINATED_SIGNUPS', 25, { sameIp24h: burst!.n });
    const susp = await one<{ id: number }>(`SELECT id FROM affiliates WHERE reg_ip_hash = $1 AND status = 'SUSPENDED' AND id <> $2 LIMIT 1`, [o.ipHash, r]);
    if (susp) await addFlag(r, 'MATCHES_SUSPENDED_ACCOUNT', 25, { suspended: susp.id });
  }
  const score = await recomputeRisk(r);
  if (score >= 50) await q(`UPDATE affiliates SET status = 'UNDER_REVIEW' WHERE id = $1 AND status = 'ACTIVE'`, [r]);
  return { ok: true as const, id: r, existing: false };
}

export async function setCustomCode(affId: number, raw: string) {
  const code = raw.trim().toUpperCase();
  const p = codeProblem(code); if (p) return p;
  const a = await one<{ code_changed_at: string | null; status: string }>('SELECT code_changed_at, status FROM affiliates WHERE id = $1', [affId]);
  if (!a || a.status === 'SUSPENDED') return 'Not allowed.';
  if (a.code_changed_at && Date.now() - new Date(a.code_changed_at).getTime() < 30 * 86400_000) return 'You can change your code once every 30 days.';
  const taken = await one('SELECT 1 FROM aff_codes WHERE code = $1', [code]);
  if (taken) return 'This code is already taken.';
  // kodet e vjetra mbeten aktive për të njëjtin partner, që linket e shpërndara të mos prishen
  await tx(async (t) => {
    await t.query(`INSERT INTO aff_codes (code, affiliate_id, kind) VALUES ($1,$2,'CUSTOM')`, [code, affId]);
    await t.query('UPDATE affiliates SET code = $2, code_changed_at = now() WHERE id = $1', [affId, code]);
    await audit('CODE_CHANGED', { code }, { affiliateId: affId, actorAffiliate: affId }, t);
  });
  return null;
}

// ───────────────────────── klikimet dhe atribuimi ─────────────────────────
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegrambot|discordbot|curl|wget|python|headless|phantom|lighthouse/i;
export async function recordClick(o: { code: string; visitorId: string; campaign: string | null; product: string | null; landing: string | null; refererHost: string | null; ipHash: string | null; ua: string; viewerCustomerId: number | null }) {
  const a = await resolveCode(o.code);
  if (!a || a.status === 'SUSPENDED') return { ok: false as const };
  const cfg = await getConfig();
  if (!cfg.programEnabled) return { ok: false as const };
  let bot = BOT.test(o.ua || '') || !o.ua;
  if (o.ipHash) {
    const n = await one<{ n: number }>(`SELECT count(*)::int AS n FROM aff_clicks WHERE ip_hash = $1 AND created_at > now() - interval '1 hour'`, [o.ipHash]);
    if ((n?.n ?? 0) >= 300) return { ok: false as const, limited: true }; // vërshim: nuk ruhet fare
    if ((n?.n ?? 0) >= 60) bot = true;
  }
  const clean = (v: string | null, n: number) => (v ? v.replace(/[^\w\-.:/]/g, '').slice(0, n) || null : null);
  const click = await one<{ id: number }>(`INSERT INTO aff_clicks (affiliate_id, visitor_id, campaign, product, landing, referer_host, ip_hash, is_bot) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [a.id, o.visitorId, clean(o.campaign, 40), clean(o.product, 40), clean(o.landing, 120), clean(o.refererHost, 80), o.ipHash, bot]);
  if (bot) return { ok: true as const, attributed: false };
  if (o.viewerCustomerId && o.viewerCustomerId === a.customer_id) return { ok: true as const, attributed: false, self: true };
  // atribuimi i parë i vlefshëm fiton; një link i ri nuk e zëvendëson derisa të skadojë
  const r = await one<{ id: number; affiliate_id: number }>(
    `INSERT INTO aff_attributions (visitor_id, affiliate_id, campaign, product, click_id, customer_id, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6, now() + make_interval(days => $7))
     ON CONFLICT (visitor_id) DO UPDATE SET affiliate_id = EXCLUDED.affiliate_id, campaign = EXCLUDED.campaign, product = EXCLUDED.product,
        click_id = EXCLUDED.click_id, first_at = now(), expires_at = EXCLUDED.expires_at, customer_id = COALESCE(aff_attributions.customer_id, EXCLUDED.customer_id)
       WHERE aff_attributions.expires_at <= now()
     RETURNING id, affiliate_id`, [o.visitorId, a.id, clean(o.campaign, 40), clean(o.product, 40), click!.id, o.viewerCustomerId, cfg.attributionDays]);
  return { ok: true as const, attributed: !!r && r.affiliate_id === a.id };
}
/** Pas hyrjes/regjistrimit: atribuimi i shfletuesit lidhet me llogarinë (pa e ndryshuar partnerin). */
export async function bindVisitorToCustomer(visitorId: string | null, customerId: number) {
  if (!visitorId) return;
  await q(`UPDATE aff_attributions SET customer_id = $2 WHERE visitor_id = $1 AND customer_id IS NULL AND expires_at > now()
           AND NOT EXISTS (SELECT 1 FROM aff_attributions x WHERE x.customer_id = $2 AND x.expires_at > now())`, [visitorId, customerId]);
}
/** Në krijimin e porosisë (para pagesës): atribuimi lidhet përfundimisht me porosinë në server. */
export async function bindOrder(orderId: number, visitorId: string | null, customerId: number | null) {
  const a = await one<{ id: number; affiliate_id: number; campaign: string | null }>(
    `SELECT id, affiliate_id, campaign FROM aff_attributions
      WHERE ((($1::text IS NOT NULL) AND visitor_id = $1) OR ($2::int IS NOT NULL AND customer_id = $2)) AND expires_at > now()
      ORDER BY first_at ASC LIMIT 1`, [visitorId, customerId]);
  if (!a) { await q(`UPDATE orders SET aff_status = 'ORGANIC' WHERE id = $1 AND aff_status IS NULL`, [orderId]); return null; }
  await q(`UPDATE orders SET aff_attribution_id = $2, aff_affiliate_id = $3, aff_campaign = $4, aff_status = 'ATTRIBUTED' WHERE id = $1 AND aff_status IS NULL`, [orderId, a.id, a.affiliate_id, a.campaign]);
  return a.affiliate_id;
}

// ───────────────────────── komisionet ─────────────────────────
type OrderRow = { id: number; number: number; amount_cents: number; currency: string; payment_status: string; paid_at: string | null; created_at: string;
  customer_email: string; customer_id: number | null; aff_affiliate_id: number | null; aff_attribution_id: number | null; aff_status: string | null; slug: string; first_at: string | null };

/** Thirret kur pagesa konfirmohet nga serveri (webhook Whop, blockchain, ose stafi). Idempotente. */
export async function createCommissions(orderId: number) {
  const cfg = await getConfig();
  return tx(async (t) => {
    const o = await txOne<OrderRow>(t, `SELECT o.id, o.number, o.amount_cents, o.currency, o.payment_status, o.paid_at, o.created_at, o.customer_email, o.customer_id,
        o.aff_affiliate_id, o.aff_attribution_id, o.aff_status, r.slug, at.first_at
      FROM orders o JOIN robots r ON r.id = o.robot_id LEFT JOIN aff_attributions at ON at.id = o.aff_attribution_id WHERE o.id = $1 FOR UPDATE OF o`, [orderId]);
    if (!o || o.payment_status !== 'PAID') return { state: 'not-paid' };
    if (!o.aff_affiliate_id) { if (!o.aff_status) await t.query(`UPDATE orders SET aff_status = 'ORGANIC' WHERE id = $1`, [o.id]); return { state: 'organic' }; }
    if (o.aff_status !== 'ATTRIBUTED') return { state: o.aff_status }; // tashmë e përpunuar, ose në shqyrtim manual
    const exclude = async (reason: string, flag?: { aff: number; signal: string; points: number }) => {
      await t.query(`UPDATE orders SET aff_status = 'EXCLUDED', aff_note = $2 WHERE id = $1`, [o.id, reason]);
      if (flag) await addFlag(flag.aff, flag.signal, flag.points, { order: o.number }, o.id, t);
      return { state: 'excluded', reason };
    };
    if (!cfg.programEnabled) return exclude('Programi i partnerëve është i çaktivizuar.');
    const prod = cfg.products[o.slug];
    if (prod?.excluded) return exclude('Produkti nuk është pjesë e programit.');
    if (o.amount_cents <= 0) return exclude('Shitje pa vlerë (falas).');
    const l1 = await txOne<{ id: number; status: string; customer_id: number; sponsor_id: number | null; rank: string; rank_rate_bps: number; risk_score: number; email: string }>(t,
      `SELECT a.id, a.status, a.customer_id, a.sponsor_id, a.rank, a.rank_rate_bps, a.risk_score, c.email FROM affiliates a JOIN customers c ON c.id = a.customer_id WHERE a.id = $1`, [o.aff_affiliate_id]);
    if (!l1) return exclude('Partneri nuk ekziston.');
    const buyerEmail = o.customer_email.trim().toLowerCase();
    if (l1.email.toLowerCase() === buyerEmail || (o.customer_id && o.customer_id === l1.customer_id))
      return exclude('Blerje nga vetë partneri (vetë-referim).', { aff: l1.id, signal: 'SELF_REFERRAL_ATTEMPT', points: 30 });
    const buyerAff = await txOne<{ id: number }>(t, `SELECT a.id FROM affiliates a JOIN customers c ON c.id = a.customer_id WHERE lower(c.email) = $1`, [buyerEmail]);
    if (buyerAff) return exclude('Blerësi është vetë partner: blerjet e pjesëmarrësve nuk gjenerojnë komisione në rrjet.', { aff: l1.id, signal: 'PARTICIPANT_PURCHASE', points: 15 });
    // klient ekzistues / lead organik: porosi të mëparshme me të njëjtin email, ose llogari para klikimit
    const prior = await txOne<{ paid: number; any_before: number }>(t,
      `SELECT count(*) FILTER (WHERE payment_status IN ('PAID','REFUNDED'))::int AS paid,
              count(*) FILTER (WHERE created_at < $3::timestamptz)::int AS any_before
         FROM orders WHERE lower(customer_email) = $1 AND id <> $2 AND created_at < (SELECT created_at FROM orders WHERE id = $2)`, [buyerEmail, o.id, o.first_at || o.created_at]);
    if ((prior?.paid ?? 0) > 0 && !prod?.repeatEligible) return exclude('Klient ekzistues / blerje e përsëritur: nuk komisionohet për këtë produkt.');
    if ((prior?.any_before ?? 0) > 0) return exclude('Lead organik ekzistues para klikimit të partnerit.');
    const acc = await txOne<{ created_at: string }>(t, `SELECT created_at FROM customers WHERE lower(email) = $1`, [buyerEmail]);
    if (acc && o.first_at && new Date(acc.created_at) < new Date(o.first_at) && (prior?.paid ?? 0) > 0) return exclude('Klient ekzistues para klikimit.');

    // zinxhiri: maksimumi 3 nivele, pa ngjeshje lart dhe pa rishpërndarje
    const base = Math.floor((o.amount_cents * (10000 - cfg.taxBps)) / 10000);
    const saleAt = o.paid_at ? new Date(o.paid_at) : new Date();
    const camp = await txOne<{ bonus_bps: number; name: string }>(t,
      `SELECT bonus_bps, name FROM aff_campaigns WHERE active AND starts_at <= $1 AND ends_at > $1 AND (robot_slug IS NULL OR robot_slug = $2) ORDER BY bonus_bps DESC LIMIT 1`, [o.created_at, o.slug]);
    let l1Rate = (prod?.l1OverrideBps ?? l1.rank_rate_bps) + (camp?.bonus_bps ?? 0);
    const levels: { lvl: number; aff: number; rate: number }[] = [];
    const seen = new Set<number>([]);
    if (cfg.levels.l1.enabled && l1.status !== 'SUSPENDED') { levels.push({ lvl: 1, aff: l1.id, rate: l1Rate }); }
    seen.add(l1.id);
    const upline: number[] = [];
    let cur = l1.sponsor_id;
    for (let i = 0; i < 2 && cur; i++) { // vetëm dy hapa lart (niveli 2 dhe 3)
      if (seen.has(cur)) { await addFlag(l1.id, 'CIRCULAR_CHAIN', 40, { order: o.number, at: cur }, o.id, t); break; }
      seen.add(cur); upline.push(cur);
      const s = await txOne<{ sponsor_id: number | null }>(t, 'SELECT sponsor_id FROM affiliates WHERE id = $1', [cur]);
      cur = s?.sponsor_id ?? null;
    }
    const lvlCfg = [cfg.levels.l2, cfg.levels.l3];
    for (let i = 0; i < upline.length; i++) {
      if (!lvlCfg[i].enabled) continue; // niveli i çaktivizuar: shuma mbetet te kompania
      const u = await txOne<{ id: number; status: string; email: string }>(t, `SELECT a.id, a.status, c.email FROM affiliates a JOIN customers c ON c.id = a.customer_id WHERE a.id = $1`, [upline[i]]);
      if (!u || u.status === 'SUSPENDED' || u.email.toLowerCase() === buyerEmail) continue;
      levels.push({ lvl: i + 2, aff: u.id, rate: lvlCfg[i].rateBps });
    }
    // kufiri i përgjithshëm, i zbatuar në server
    const total = levels.reduce((s, x) => s + x.rate, 0);
    let note: string | null = camp ? `Fushata: ${camp.name} (+${camp.bonus_bps / 100}%)` : null;
    if (total > cfg.maxTotalBps) {
      const over = total - cfg.maxTotalBps; const l = levels.find((x) => x.lvl === 1);
      if (l) { l.rate = Math.max(0, l.rate - over); l1Rate = l.rate; }
      note = (note ? note + ' · ' : '') + `Kufizuar te ${cfg.maxTotalBps / 100}%`;
    }
    // vetë-referim i dyshuar: blerësi vjen nga e njëjta IP me të cilën u regjistrua partneri ose me të cilën klikoi vetë kur ishte i kyçur
    const ipRow = await txOne<{ client_ip: string | null }>(t, 'SELECT client_ip FROM orders WHERE id = $1', [o.id]);
    const buyerIp = ipRow?.client_ip ? hashId('ip:' + ipRow.client_ip) : null;
    let suspect = false;
    if (buyerIp) {
      const m = await txOne<{ hit: boolean }>(t, `SELECT (a.reg_ip_hash = $2 OR EXISTS (SELECT 1 FROM aff_attributions x JOIN aff_clicks k ON k.id = x.click_id
                 WHERE x.customer_id = a.customer_id AND k.ip_hash = $2)) AS hit FROM affiliates a WHERE a.id = $1`, [l1.id, buyerIp]);
      if (m?.hit) { suspect = true; await addFlag(l1.id, 'SELF_REFERRAL_SUSPECTED', 20, { order: o.number, reason: 'buyer IP matches partner IP' }, o.id, t); }
    }
    const held = l1.status === 'UNDER_REVIEW' || l1.risk_score >= 50 || suspect;
    const releaseAt = new Date(saleAt.getTime() + cfg.pendingDays * 86400_000);
    const reserveAt = new Date(saleAt.getTime() + cfg.reserveDays * 86400_000);
    const created: number[] = [];
    for (const lv of levels) {
      const amount = Math.floor((base * lv.rate) / 10000);
      if (amount <= 0) continue;
      const reserve = Math.floor((amount * cfg.reserveBps) / 10000);
      const status = held ? 'UNDER_REVIEW' : 'PENDING';
      const c = await txOne<{ id: number }>(t,
        `INSERT INTO aff_commissions (public_id, order_id, affiliate_id, level, rate_bps, base_cents, amount_cents, reserve_cents, currency, status, config_version, rank_at_sale, sale_at, release_at, reserve_release_at, note)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) ON CONFLICT DO NOTHING RETURNING id`,
        [pubId('C'), o.id, lv.aff, lv.lvl, lv.rate, base, amount, reserve, o.currency, status, cfg.version || null, lv.lvl === 1 ? l1.rank : null, saleAt.toISOString(), releaseAt.toISOString(), reserveAt.toISOString(), note]);
      if (!c) continue;
      await post(t, `Komision niveli ${lv.lvl} · porosia #GG-${o.number}`, [{ account: EXPENSE, amount: -amount, commissionId: c.id }, { account: acct(lv.aff, 'pending'), affiliateId: lv.aff, amount, commissionId: c.id }]);
      await event(t, c.id, null, status, held ? (suspect ? 'Krijuar, në shqyrtim (IP e blerësit si e partnerit)' : 'Krijuar, në shqyrtim (rrezik i lartë)') : 'Krijuar pas konfirmimit të pagesës në server', amount);
      created.push(c.id);
    }
    await t.query(`UPDATE orders SET aff_status = 'COMMISSIONED', aff_base_cents = $2, aff_note = $3 WHERE id = $1`, [o.id, base, note]);
    return { state: 'commissioned', created: created.length };
  });
}

/** Ngrirja: shumat kalojnë në "të ngrira" dhe mbahet mend statusi i mëparshëm. */
async function freeze(t: Tx, c: CommRow, reason: string, userId: number | null) {
  if (['FROZEN', 'REVERSED', 'CANCELLED'].includes(c.status)) return;
  if (['PROCESSING', 'PAID'].includes(c.status)) { await event(t, c.id, c.status, c.status, `Kontestim/rimbursim pas pagesës: ${reason}`, null, userId); return; }
  const b = await commBuckets(t, c.id);
  const entries: Entry[] = [];
  for (const k of ['pending', 'available', 'reserved'] as const) if ((b[k] ?? 0) > 0) entries.push(...move(c.affiliate_id, k, 'frozen', b[k], c.id));
  await post(t, `Ngrirje · ${reason}`, entries);
  await t.query(`UPDATE aff_commissions SET status = 'FROZEN', status_before_freeze = $2 WHERE id = $1`, [c.id, c.status]);
  await event(t, c.id, c.status, 'FROZEN', reason, null, userId);
}
async function unfreeze(t: Tx, c: CommRow, reason: string, userId: number | null) {
  if (c.status !== 'FROZEN') return;
  const b = await commBuckets(t, c.id);
  const fz = b.frozen ?? 0;
  const entries: Entry[] = [];
  let to = c.status_before_freeze || 'PENDING';
  if (c.released_at) {
    const reservePart = c.reserve_released_at ? 0 : Math.min(c.reserve_cents, fz);
    entries.push(...move(c.affiliate_id, 'frozen', 'reserved', reservePart, c.id), ...move(c.affiliate_id, 'frozen', 'available', fz - reservePart, c.id));
    to = 'AVAILABLE';
  } else entries.push(...move(c.affiliate_id, 'frozen', 'pending', fz, c.id));
  if (to === 'FROZEN') to = 'PENDING';
  await post(t, `Rikthim · ${reason}`, entries);
  await t.query(`UPDATE aff_commissions SET status = $2, status_before_freeze = NULL WHERE id = $1`, [c.id, to]);
  await event(t, c.id, 'FROZEN', to, reason, null, userId);
}
/** Kthimi i plotë: partneri humbet të gjithë shumën. Nëse është tërhequr, krijohet bilanc negativ i rikuperueshëm. */
async function reverse(t: Tx, c: CommRow, reason: string, status: 'REVERSED' | 'CANCELLED', userId: number | null) {
  if (['REVERSED', 'CANCELLED'].includes(c.status)) return;
  const b = await commBuckets(t, c.id);
  const entries: Entry[] = [];
  let held = 0;
  for (const k of ['pending', 'reserved', 'frozen'] as const) if ((b[k] ?? 0) > 0) { entries.push(...move(c.affiliate_id, k, EXPENSE, b[k], c.id)); held += b[k]; }
  const released = c.amount_cents - held; // pjesa që ishte bërë e disponueshme (ose është tërhequr)
  if (released > 0) entries.push(...move(c.affiliate_id, 'available', EXPENSE, released, c.id));
  await post(t, `${status === 'CANCELLED' ? 'Anulim' : 'Kthim'} · ${reason}`, entries);
  await t.query(`UPDATE aff_commissions SET status = $2 WHERE id = $1`, [c.id, status]);
  await event(t, c.id, c.status, status, reason + (released > 0 && ['PAID', 'PROCESSING'].includes(c.status) ? ' (shuma ishte paguar: bilanc negativ i rikuperueshëm nga fitimet e ardhshme)' : ''), -c.amount_cents, userId);
}
export const DISPUTE_CLOSED = ['won', 'prevented', 'closed', 'warning_closed', 'resolved', 'lost'];
type CommRow = { id: number; affiliate_id: number; level: number; status: string; status_before_freeze: string | null; amount_cents: number; reserve_cents: number; rate_bps: number; base_cents: number; released_at: string | null; reserve_released_at: string | null };
const COMM_SEL = 'SELECT id, affiliate_id, level, status, status_before_freeze, amount_cents, reserve_cents, rate_bps, base_cents, released_at, reserve_released_at FROM aff_commissions';

/** Sinkronizon komisionet me gjendjen e porosisë: rimbursim, kontestim, anulim. Thirret nga çdo vend që e ndryshon porosinë. */
export async function syncOrder(orderId: number, reason: string, userId: number | null = null) {
  return tx(async (t) => {
    const o = await txOne<{ id: number; number: number; payment_status: string; dispute_status: string | null; amount_cents: number; whop_refund_status: string | null }>(t,
      'SELECT id, number, payment_status, dispute_status, amount_cents, whop_refund_status FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
    if (!o) return;
    const acc = await txOne<{ refund_status: string; amount_cents: number; installation_activated_at: string | null; activation_notified_at: string | null; refund_type: string | null; refund_requested_at: string | null; refund_taxes_cents: number; refund_work_cents: number | null; refund_manual_cents: number | null }>(t,
      `SELECT refund_status, amount_cents, installation_activated_at, activation_notified_at, refund_type, refund_requested_at, refund_taxes_cents, refund_work_cents, refund_manual_cents
         FROM terms_acceptances WHERE order_id = $1 ORDER BY accepted_at DESC LIMIT 1`, [orderId]);
    const comms = (await t.query(`${COMM_SEL} WHERE order_id = $1 FOR UPDATE`, [orderId])) as CommRow[];
    if (!comms.length) return;
    const ds = o.dispute_status || '';
    const lost = ds === 'lost';
    // çdo kontestim që nuk është mbyllur përfundimisht konsiderohet i hapur (edhe statuse të reja/të panjohura)
    const disputeOpen = !!ds && !DISPUTE_CLOSED.includes(ds);
    const whopPending = !!o.whop_refund_status && !['succeeded', 'failed', 'canceled', 'cancelled', 'rejected'].includes(o.whop_refund_status);
    const refundPending = whopPending || (acc && ['REQUESTED', 'MANUAL_REVIEW', 'APPROVED'].includes(acc.refund_status));
    if (o.payment_status === 'REFUNDED' || lost || ['CANCELLED', 'PENDING'].includes(o.payment_status)) {
      // rimbursim me tarifë instalimi të mbajtur → anulohet i gjithë komisioni i produktit
      const retained = acc ? refundCalc({ ...acc, refund_type: acc.refund_type as never }).deduction > 0 : false;
      const st = o.payment_status === 'REFUNDED' && retained ? 'CANCELLED' : 'REVERSED';
      const why = lost ? 'Kontestimi (chargeback) u humb' : o.payment_status === 'REFUNDED' ? (retained ? 'Rimbursim me tarifë instalimi të mbajtur' : 'Rimbursim i plotë') : 'Pagesa u anulua';
      for (const c of comms) await reverse(t, c, `${why} · ${reason}`, st as 'REVERSED' | 'CANCELLED', userId);
      if (lost) for (const c of comms.filter((x) => x.level === 1)) await addFlag(c.affiliate_id, 'CHARGEBACK_LOST', 30, { order: o.number }, o.id, t);
    } else if (disputeOpen || refundPending) {
      for (const c of comms) await freeze(t, c, `${disputeOpen ? 'Kontestim i hapur' : 'Kërkesë rimbursimi'} · ${reason}`, userId);
    } else {
      for (const c of comms) await unfreeze(t, c, `${ds === 'won' || ds === 'prevented' ? 'Kontestimi u fitua' : 'Kërkesa u mbyll pa rimbursim'} · ${reason}`, userId);
    }
  });
}

/** Rregullim i pjesshëm i çmimit: komisionet rillogariten me të njëjtën përqindje (nuk rriten kurrë në heshtje me rang më të lartë). */
export async function adjustOrderBase(orderId: number, newAmountCents: number, reason: string, userId: number | null) {
  const cfg = await getConfig();
  return tx(async (t) => {
    const comms = (await t.query(`${COMM_SEL} WHERE order_id = $1 AND status NOT IN ('REVERSED','CANCELLED') FOR UPDATE`, [orderId])) as CommRow[];
    const base = Math.floor((newAmountCents * (10000 - cfg.taxBps)) / 10000);
    for (const c of comms) {
      const amount = Math.floor((base * c.rate_bps) / 10000);
      const delta = amount - c.amount_cents;
      if (delta === 0) continue;
      const entries: Entry[] = [];
      if (delta < 0) { // zbritet nga kovat sipas radhës; çfarë mbetet merret nga "disponueshme" (mund të dalë negative)
        let left = -delta; const b = await commBuckets(t, c.id);
        for (const k of ['pending', 'frozen', 'reserved', 'available'] as const) {
          const take = k === 'available' ? left : Math.min(left, Math.max(0, b[k] ?? 0));
          if (take > 0) { entries.push(...move(c.affiliate_id, k, EXPENSE, take, c.id)); left -= take; }
          if (!left) break;
        }
      } else entries.push(...move(c.affiliate_id, EXPENSE, c.released_at ? 'available' : 'pending', delta, c.id));
      await post(t, `Rillogaritje · ${reason}`, entries);
      const reserve = Math.floor((amount * cfg.reserveBps) / 10000);
      await t.query('UPDATE aff_commissions SET base_cents = $2, amount_cents = $3, reserve_cents = LEAST(reserve_cents, $4) WHERE id = $1', [c.id, base, amount, reserve]);
      await event(t, c.id, c.status, c.status, `Rillogaritje: ${reason}`, delta, userId);
    }
    await t.query('UPDATE orders SET aff_base_cents = $2 WHERE id = $1', [orderId, base]);
    await audit('ORDER_BASE_ADJUSTED', { orderId, newAmountCents, reason }, { userId }, t);
  });
}

// ───────────────────────── punët e përditshme ─────────────────────────
/** Lirimi: pas periudhës së pritjes 90% bëhet e disponueshme, 10% mbetet rezervë deri në 90 ditë nga pagesa. */
/**
 * Afati i kthimit të parave (72 orë) duhet të ketë mbaruar para se komisioni të bëhet i tërheqshëm.
 * Sipas kushteve, afati nis me konfirmimin me shkrim të instalimit/aktivizimit; për porositë pa regjistër kushtesh, nga pagesa.
 */
export const REFUND_LOCK_SQL = `(
  (EXISTS (SELECT 1 FROM terms_acceptances ta WHERE ta.order_id = o.id)
     AND (SELECT max(ta.activation_notified_at) FROM terms_acceptances ta WHERE ta.order_id = o.id) + make_interval(hours => ${REFUND_WINDOW_HOURS}) <= now())
  OR (NOT EXISTS (SELECT 1 FROM terms_acceptances ta WHERE ta.order_id = o.id) AND o.paid_at + make_interval(hours => ${REFUND_WINDOW_HOURS}) <= now()))`;

export async function releaseDue(opts: { affiliateId?: number } = {}) {
  const due = await q<{ id: number }>(`SELECT c.id FROM aff_commissions c JOIN orders o ON o.id = c.order_id
     WHERE c.status = 'PENDING' AND c.release_at <= now() AND o.payment_status = 'PAID' AND ${REFUND_LOCK_SQL}
       ${opts.affiliateId ? 'AND c.affiliate_id = ' + Number(opts.affiliateId) : ''}
       AND (o.dispute_status IS NULL OR o.dispute_status IN ('won','prevented','closed','warning_closed','resolved'))
       AND (o.whop_refund_status IS NULL OR o.whop_refund_status IN ('failed','canceled','cancelled','rejected'))
       AND NOT EXISTS (SELECT 1 FROM terms_acceptances ta WHERE ta.order_id = o.id AND ta.refund_status IN ('REQUESTED','MANUAL_REVIEW','APPROVED'))
       AND NOT EXISTS (SELECT 1 FROM affiliates a WHERE a.id = c.affiliate_id AND (a.status <> 'ACTIVE' OR a.risk_score >= 50)) LIMIT 500`);
  let released = 0;
  for (const d of due) await tx(async (t) => {
    const c = await txOne<CommRow>(t, `${COMM_SEL} WHERE id = $1 FOR UPDATE`, [d.id]);
    if (!c || c.status !== 'PENDING') return;
    const b = await commBuckets(t, c.id);
    const p = b.pending ?? 0; const res = Math.min(c.reserve_cents, p);
    await post(t, 'Lirim pas periudhës së pritjes', [...move(c.affiliate_id, 'pending', 'available', p - res, c.id), ...move(c.affiliate_id, 'pending', 'reserved', res, c.id)]);
    await t.query(`UPDATE aff_commissions SET status = 'AVAILABLE', released_at = now() WHERE id = $1`, [c.id]);
    await event(t, c.id, 'PENDING', 'AVAILABLE', `E disponueshme; rezervë ${res} cent deri në lirimin e rezervës`, p - res);
    released++;
  });
  const res = await q<{ id: number }>(`SELECT c.id FROM aff_commissions c JOIN orders o ON o.id = c.order_id WHERE c.released_at IS NOT NULL AND c.reserve_released_at IS NULL
     AND c.reserve_release_at <= now() AND c.status IN ('AVAILABLE','PROCESSING','PAID') AND o.payment_status = 'PAID' AND COALESCE(o.dispute_status,'') <> 'lost' LIMIT 500`);
  let reserves = 0;
  for (const d of res) await tx(async (t) => {
    const c = await txOne<CommRow>(t, `${COMM_SEL} WHERE id = $1 FOR UPDATE`, [d.id]);
    if (!c || c.reserve_released_at || !['AVAILABLE', 'PROCESSING', 'PAID'].includes(c.status)) return;
    const b = await commBuckets(t, c.id);
    await post(t, 'Lirim i rezervës', move(c.affiliate_id, 'reserved', 'available', Math.max(0, b.reserved ?? 0), c.id));
    await t.query('UPDATE aff_commissions SET reserve_released_at = now() WHERE id = $1', [c.id]);
    await event(t, c.id, c.status, c.status, 'Rezerva u lirua', b.reserved ?? 0);
    reserves++;
  });
  return { released, reserves };
}

/** Rangjet rillogariten një herë në muaj (ose me dorë). Vlejnë vetëm për shitjet e ardhshme. */
export async function recalcRanks(opts: { force?: boolean; affiliateId?: number } = {}) {
  const cfg = await getConfig();
  const days = cfg.qualificationDays;
  const affs = await q<{ id: number; rank: string; rank_rate_bps: number; rank_checked_at: string | null }>(
    `SELECT id, rank, rank_rate_bps, rank_checked_at FROM affiliates WHERE status <> 'SUSPENDED' ${opts.affiliateId ? 'AND id = $1' : ''}`, opts.affiliateId ? [opts.affiliateId] : []);
  const month = new Date().toISOString().slice(0, 7);
  let changed = 0;
  for (const a of affs) {
    if (!opts.force && a.rank_checked_at && new Date(a.rank_checked_at).toISOString().slice(0, 7) === month) continue;
    const s = await qualification(a.id, days);
    const r = rankFor(cfg, s.qualified, s.personalSales);
    if (r.rank !== a.rank || r.rateBps !== a.rank_rate_bps) {
      await q('UPDATE affiliates SET rank = $2, rank_rate_bps = $3, rank_checked_at = now() WHERE id = $1', [a.id, r.rank, r.rateBps]);
      const basis = s.qualified >= r.minQualified && r.minQualified > 0 ? `${s.qualified} partnerë të kualifikuar` : `${s.personalSales} shitje personale`;
      await q('INSERT INTO aff_rank_history (affiliate_id, from_rank, to_rank, rate_bps, qualified_directs, personal_sales, basis) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [a.id, a.rank, r.rank, r.rateBps, s.qualified, s.personalSales, r.rank === 'BRONZE' ? 'Rivlerësim mujor' : basis]);
      changed++;
    } else await q('UPDATE affiliates SET rank_checked_at = now() WHERE id = $1', [a.id]);
  }
  return { checked: affs.length, changed };
}
/** Partner i kualifikuar: aktiv, email i verifikuar, me të paktën një shitje reale të lëshuar (pas periudhës së pritjes), pa kthim, brenda X ditëve. */
export async function qualification(affId: number, days = 90) {
  const r = await one<{ invited: number; qualified: number; active: number; personal: number }>(
    `SELECT
       (SELECT count(*)::int FROM affiliates WHERE sponsor_id = $1) AS invited,
       (SELECT count(*)::int FROM affiliates d JOIN customers cu ON cu.id = d.customer_id
         WHERE d.sponsor_id = $1 AND d.status = 'ACTIVE' AND d.risk_score < 50 AND cu.email_verified_at IS NOT NULL
           AND EXISTS (SELECT 1 FROM aff_commissions c WHERE c.affiliate_id = d.id AND c.level = 1 AND c.status IN ('AVAILABLE','PROCESSING','PAID')
                        AND c.sale_at > now() - make_interval(days => $2))) AS qualified,
       (SELECT count(*)::int FROM affiliates d WHERE d.sponsor_id = $1 AND d.status = 'ACTIVE'
           AND EXISTS (SELECT 1 FROM aff_commissions c WHERE c.affiliate_id = d.id AND c.level = 1 AND c.status NOT IN ('REVERSED','CANCELLED') AND c.sale_at > now() - make_interval(days => $2))) AS active,
       (SELECT count(*)::int FROM aff_commissions c WHERE c.affiliate_id = $1 AND c.level = 1 AND c.status IN ('AVAILABLE','PROCESSING','PAID')
           AND c.sale_at > now() - make_interval(days => $2)) AS personal`, [affId, days]);
  return { invited: r?.invited ?? 0, qualified: r?.qualified ?? 0, active: r?.active ?? 0, personalSales: r?.personal ?? 0, pending: Math.max(0, (r?.invited ?? 0) - (r?.qualified ?? 0)) };
}

/** Kontrolli financiar ditor: libri i balancuar, kovat jo-negative, komisionet në përputhje me porositë. */
export async function reconcile() {
  const findings: { kind: string; detail: unknown }[] = [];
  const unb = await q<{ txn_id: string; s: number }>('SELECT txn_id, sum(amount_cents)::int AS s FROM aff_ledger GROUP BY txn_id HAVING sum(amount_cents) <> 0 LIMIT 20');
  for (const u of unb) findings.push({ kind: 'UNBALANCED_TXN', detail: u });
  const neg = await q<{ account: string; s: number }>(`SELECT account, sum(amount_cents)::int AS s FROM aff_ledger WHERE affiliate_id IS NOT NULL AND account NOT LIKE '%:available' GROUP BY account HAVING sum(amount_cents) < 0 LIMIT 20`);
  for (const n of neg) findings.push({ kind: 'NEGATIVE_BUCKET', detail: n });
  const mism = await q<{ id: number; public_id: string; amount_cents: number; held: number }>(
    `SELECT c.id, c.public_id, c.amount_cents, COALESCE((SELECT sum(l.amount_cents) FROM aff_ledger l WHERE l.commission_id = c.id AND l.affiliate_id IS NOT NULL),0)::int AS held
       FROM aff_commissions c WHERE c.status IN ('PENDING','UNDER_REVIEW','FROZEN') LIMIT 2000`);
  for (const m of mism) if (m.held !== m.amount_cents) findings.push({ kind: 'COMMISSION_LEDGER_MISMATCH', detail: m });
  const stale = await q<{ public_id: string; number: number }>(
    `SELECT c.public_id, o.number FROM aff_commissions c JOIN orders o ON o.id = c.order_id WHERE c.status NOT IN ('REVERSED','CANCELLED') AND o.payment_status IN ('REFUNDED','CANCELLED') LIMIT 50`);
  for (const s of stale) findings.push({ kind: 'COMMISSION_ON_REFUNDED_ORDER', detail: s });
  const miss = await q<{ number: number }>(`SELECT number FROM orders WHERE payment_status = 'PAID' AND aff_status = 'ATTRIBUTED' AND paid_at < now() - interval '1 hour' LIMIT 50`);
  for (const m of miss) findings.push({ kind: 'PAID_ORDER_NOT_PROCESSED', detail: m });
  await q('INSERT INTO aff_recon_runs (kind, ok, findings) VALUES ($1,$2,$3::jsonb)', ['LEDGER', findings.length === 0, JSON.stringify(findings)]);
  return { ok: findings.length === 0, findings };
}

/** Rikuperim automatik i porosive të paguara që s'u përpunuan (p.sh. gabim i përkohshëm). */
export async function processMissed() {
  const rows = await q<{ id: number }>(`SELECT id FROM orders WHERE payment_status = 'PAID' AND aff_status = 'ATTRIBUTED' LIMIT 200`);
  for (const r of rows) await createCommissions(r.id).catch((e) => console.error('[aff missed]', (e as Error).message));
  return rows.length;
}

export { acct as ledgerAccount, CASH as CASH_ACCOUNT, EXPENSE as EXPENSE_ACCOUNT, move as ledgerMove };
export type { AffConfig };
