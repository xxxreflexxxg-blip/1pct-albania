// Leximet për panelin e partnerit. Çdo pyetje filtrohet me ID-në e partnerit të sesionit; asnjë email/telefon/pagesë e klientëve nuk del.
import 'server-only';
import { one, q } from '../db';
import { balances, qualification } from './engine';
import { getConfig, nextPayoutDate, RANKS } from './config';

export type Range = { from: string; to: string };
export function parseRange(sp: { from?: string; to?: string }, days = 30): Range {
  const ok = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const to = ok(sp.to) || new Date().toISOString().slice(0, 10);
  const from = ok(sp.from) || new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  return { from, to };
}
const endOf = (d: string) => `${d}T23:59:59.999Z`;

export async function myAffiliate(customerId: number) {
  return one<{ id: number; code: string; public_name: string; status: string; sponsor_id: number | null; risk_score: number; rank: string; rank_rate_bps: number; leaderboard_opt_in: boolean;
    totp_enabled_at: string | null; kyc_status: string; kyc_note: string | null; payout_method: string | null; payout_masked: string | null; payout_hold_until: string | null; payout_verified_at: string | null;
    created_at: string; code_changed_at: string | null; terms_version: string }>(
    `SELECT id, code, public_name, status, sponsor_id, risk_score, rank, rank_rate_bps, leaderboard_opt_in, totp_enabled_at, kyc_status, kyc_note, payout_method, payout_masked,
            payout_hold_until, payout_verified_at, created_at, code_changed_at, terms_version FROM affiliates WHERE customer_id = $1`, [customerId]);
}

export async function overview(affId: number) {
  const [b, cfg, qual] = await Promise.all([balances(affId), getConfig(), qualification(affId)]);
  const s = await one<{ total: number; personal_sales: number; personal_rev: number; team_sales: number; team_rev: number; reversed: number }>(
    `SELECT COALESCE(sum(amount_cents) FILTER (WHERE status NOT IN ('REVERSED','CANCELLED')),0)::int AS total,
            count(*) FILTER (WHERE level = 1 AND status NOT IN ('REVERSED','CANCELLED'))::int AS personal_sales,
            COALESCE(sum(base_cents) FILTER (WHERE level = 1 AND status NOT IN ('REVERSED','CANCELLED')),0)::int AS personal_rev,
            count(*) FILTER (WHERE level > 1 AND status NOT IN ('REVERSED','CANCELLED'))::int AS team_sales,
            COALESCE(sum(base_cents) FILTER (WHERE level > 1 AND status NOT IN ('REVERSED','CANCELLED')),0)::int AS team_rev,
            count(*) FILTER (WHERE level = 1 AND status IN ('REVERSED','CANCELLED'))::int AS reversed
       FROM aff_commissions WHERE affiliate_id = $1`, [affId]);
  return { balances: b, stats: s!, qual, nextPayout: nextPayoutDate(cfg), cfg };
}

export async function earningsSeries(affId: number, r: Range, unit: 'day' | 'week' | 'month') {
  return q<{ bucket: string; cents: number }>(
    `SELECT to_char(date_trunc('${unit}', sale_at), 'YYYY-MM-DD') AS bucket, COALESCE(sum(amount_cents),0)::int AS cents
       FROM aff_commissions WHERE affiliate_id = $1 AND status NOT IN ('REVERSED','CANCELLED') AND sale_at BETWEEN $2::timestamptz AND $3::timestamptz
      GROUP BY 1 ORDER BY 1`, [affId, r.from, endOf(r.to)]);
}

export async function analytics(affId: number, r: Range) {
  const c = await one<{ clicks: number; visitors: number; bots: number }>(
    `SELECT count(*) FILTER (WHERE NOT is_bot)::int AS clicks, count(DISTINCT visitor_id) FILTER (WHERE NOT is_bot)::int AS visitors, count(*) FILTER (WHERE is_bot)::int AS bots
       FROM aff_clicks WHERE affiliate_id = $1 AND created_at BETWEEN $2::timestamptz AND $3::timestamptz`, [affId, r.from, endOf(r.to)]);
  const o = await one<{ orders: number; paid: number; refunded: number; revenue: number }>(
    `SELECT count(*)::int AS orders, count(*) FILTER (WHERE payment_status IN ('PAID','REFUNDED'))::int AS paid,
            count(*) FILTER (WHERE payment_status = 'REFUNDED')::int AS refunded,
            COALESCE(sum(amount_cents) FILTER (WHERE payment_status = 'PAID'),0)::int AS revenue
       FROM orders WHERE aff_affiliate_id = $1 AND created_at BETWEEN $2::timestamptz AND $3::timestamptz`, [affId, r.from, endOf(r.to)]);
  const products = await q<{ name: string; sales: number; revenue: number; earned: number }>(
    `SELECT r.name, count(*)::int AS sales, COALESCE(sum(c.base_cents),0)::int AS revenue, COALESCE(sum(c.amount_cents),0)::int AS earned
       FROM aff_commissions c JOIN orders o ON o.id = c.order_id JOIN robots r ON r.id = o.robot_id
      WHERE c.affiliate_id = $1 AND c.level = 1 AND c.status NOT IN ('REVERSED','CANCELLED') AND c.sale_at BETWEEN $2::timestamptz AND $3::timestamptz
      GROUP BY r.name ORDER BY revenue DESC`, [affId, r.from, endOf(r.to)]);
  const clicksDaily = await q<{ bucket: string; n: number }>(
    `SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS bucket, count(*)::int AS n FROM aff_clicks
      WHERE affiliate_id = $1 AND NOT is_bot AND created_at BETWEEN $2::timestamptz AND $3::timestamptz GROUP BY 1 ORDER BY 1`, [affId, r.from, endOf(r.to)]);
  const growth = await q<{ bucket: string; n: number }>(
    `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS bucket, count(*)::int AS n FROM affiliates WHERE sponsor_id = $1 GROUP BY 1 ORDER BY 1 LIMIT 24`, [affId]);
  const campaigns = await q<{ campaign: string; clicks: number }>(
    `SELECT COALESCE(campaign,'—') AS campaign, count(*)::int AS clicks FROM aff_clicks WHERE affiliate_id = $1 AND NOT is_bot AND created_at BETWEEN $2::timestamptz AND $3::timestamptz GROUP BY 1 ORDER BY 2 DESC LIMIT 10`, [affId, r.from, endOf(r.to)]);
  return { clicks: c!, orders: o!, products, clicksDaily, growth, campaigns };
}

export type CommFilter = { from?: string; to?: string; status?: string; level?: string; product?: string; min?: string; max?: string; page?: string };
export async function commissions(affId: number, f: CommFilter, limit = 50) {
  const w: string[] = ['c.affiliate_id = $1']; const p: unknown[] = [affId];
  const add = (sql: string, v: unknown) => { p.push(v); w.push(sql.replace('?', '$' + p.length)); };
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) add('c.sale_at >= ?::timestamptz', f.from);
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) add('c.sale_at <= ?::timestamptz', endOf(f.to));
  if (f.status && /^[A-Z_]+$/.test(f.status)) add('c.status = ?', f.status);
  if (f.level && /^[123]$/.test(f.level)) add('c.level = ?', Number(f.level));
  if (f.product && /^[a-z0-9-]+$/.test(f.product)) add('r.slug = ?', f.product);
  if (f.min && /^\d+(\.\d+)?$/.test(f.min)) add('c.amount_cents >= ?', Math.round(Number(f.min) * 100));
  if (f.max && /^\d+(\.\d+)?$/.test(f.max)) add('c.amount_cents <= ?', Math.round(Number(f.max) * 100));
  const page = Math.max(1, Number(f.page) || 1);
  const rows = await q<{ id: number; public_id: string; number: number; product: string; level: number; rate_bps: number; base_cents: number; amount_cents: number; reserve_cents: number; currency: string;
    status: string; sale_at: string; release_at: string; reserve_release_at: string; reserve_released_at: string | null; note: string | null;
    has_terms: boolean; activated_at: string | null; refund_status: string | null; dispute_status: string | null; paid_at: string | null }>(
    `SELECT c.id, c.public_id, o.number, r.name AS product, c.level, c.rate_bps, c.base_cents, c.amount_cents, c.reserve_cents, c.currency, c.status, c.sale_at, c.release_at,
            c.reserve_release_at, c.reserve_released_at, c.note, o.paid_at, o.dispute_status,
            EXISTS (SELECT 1 FROM terms_acceptances ta WHERE ta.order_id = o.id) AS has_terms,
            (SELECT max(ta.activation_notified_at) FROM terms_acceptances ta WHERE ta.order_id = o.id) AS activated_at,
            (SELECT ta.refund_status FROM terms_acceptances ta WHERE ta.order_id = o.id ORDER BY ta.accepted_at DESC LIMIT 1) AS refund_status
       FROM aff_commissions c JOIN orders o ON o.id = c.order_id JOIN robots r ON r.id = o.robot_id WHERE ${w.join(' AND ')}
      ORDER BY c.sale_at DESC, c.id DESC LIMIT ${limit + 1} OFFSET ${(page - 1) * limit}`, p);
  return { rows: rows.slice(0, limit), more: rows.length > limit, page };
}
export const commissionEvents = (affId: number, ids: number[]) => ids.length ? q<{ commission_id: number; from_status: string | null; to_status: string; amount_cents: number | null; reason: string; created_at: string }>(
  `SELECT e.commission_id, e.from_status, e.to_status, e.amount_cents, e.reason, e.created_at FROM aff_commission_events e JOIN aff_commissions c ON c.id = e.commission_id
    WHERE c.affiliate_id = $1 AND e.commission_id = ANY($2::int[]) ORDER BY e.created_at`, [affId, ids]) : Promise.resolve([]);

/** Anëtarët e rrjetit (vetëm 3 nivele, me emra publikë). */
export async function teamMembers(affId: number, o: { level?: number; q?: string; filter?: string; page?: number }) {
  const page = Math.max(1, o.page || 1), lim = 50;
  const rows = await q<{ id: number; public_name: string; level: number; parent_id: number; joined: string; status: string; sales: number; my_earned: number; qualified: boolean; children: number }>(
    `WITH RECURSIVE t AS (
        SELECT id, sponsor_id, 1 AS level FROM affiliates WHERE sponsor_id = $1
        UNION ALL SELECT a.id, a.sponsor_id, t.level + 1 FROM affiliates a JOIN t ON a.sponsor_id = t.id WHERE t.level < 3)
     SELECT a.id, a.public_name, t.level, t.sponsor_id AS parent_id, to_char(a.created_at, 'YYYY-MM') AS joined,
            CASE WHEN a.status = 'ACTIVE' THEN 'ACTIVE' ELSE 'INACTIVE' END AS status,
            (SELECT count(*)::int FROM aff_commissions c WHERE c.affiliate_id = a.id AND c.level = 1 AND c.status NOT IN ('REVERSED','CANCELLED')) AS sales,
            (SELECT COALESCE(sum(m.amount_cents),0)::int FROM aff_commissions m JOIN aff_commissions c2 ON c2.order_id = m.order_id AND c2.level = 1 AND c2.affiliate_id = a.id
               WHERE m.affiliate_id = $1 AND m.status NOT IN ('REVERSED','CANCELLED')) AS my_earned,
            EXISTS (SELECT 1 FROM aff_commissions c WHERE c.affiliate_id = a.id AND c.level = 1 AND c.status IN ('AVAILABLE','PROCESSING','PAID') AND c.sale_at > now() - interval '90 days') AS qualified,
            (SELECT count(*)::int FROM affiliates x WHERE x.sponsor_id = a.id) AS children
       FROM t JOIN affiliates a ON a.id = t.id
      WHERE ($2::int IS NULL OR t.level = $2) AND ($3::text = '' OR a.public_name ILIKE '%' || $3 || '%')
        AND ($4::text = '' OR ($4 = 'qualified' AND EXISTS (SELECT 1 FROM aff_commissions c WHERE c.affiliate_id = a.id AND c.level = 1 AND c.status IN ('AVAILABLE','PROCESSING','PAID') AND c.sale_at > now() - interval '90 days'))
             OR ($4 = 'active' AND a.status = 'ACTIVE'))
      ORDER BY t.level, a.created_at DESC LIMIT ${lim + 1} OFFSET ${(page - 1) * lim}`, [affId, o.level || null, (o.q || '').slice(0, 40), o.filter || '']);
  return { rows: rows.slice(0, lim), more: rows.length > lim, page };
}
export async function teamTotals(affId: number) {
  return one<{ l1: number; l2: number; l3: number; active: number; team_sales: number; team_earned: number }>(
    `WITH RECURSIVE t AS (SELECT id, 1 AS level FROM affiliates WHERE sponsor_id = $1 UNION ALL SELECT a.id, t.level + 1 FROM affiliates a JOIN t ON a.sponsor_id = t.id WHERE t.level < 3)
     SELECT count(*) FILTER (WHERE level = 1)::int AS l1, count(*) FILTER (WHERE level = 2)::int AS l2, count(*) FILTER (WHERE level = 3)::int AS l3,
            count(*) FILTER (WHERE a.status = 'ACTIVE')::int AS active,
            (SELECT count(*)::int FROM aff_commissions c WHERE c.level = 1 AND c.affiliate_id IN (SELECT id FROM t) AND c.status NOT IN ('REVERSED','CANCELLED')) AS team_sales,
            (SELECT COALESCE(sum(amount_cents),0)::int FROM aff_commissions WHERE affiliate_id = $1 AND level > 1 AND status NOT IN ('REVERSED','CANCELLED')) AS team_earned
       FROM t JOIN affiliates a ON a.id = t.id`, [affId]);
}
/** A është nyja brenda 3 niveleve të rrjetit të këtij partneri? (për pemën interaktive) */
export async function inDownline(affId: number, nodeId: number) {
  const r = await one<{ ok: boolean }>(`WITH RECURSIVE t AS (SELECT id, 1 AS level FROM affiliates WHERE sponsor_id = $1 UNION ALL SELECT a.id, t.level + 1 FROM affiliates a JOIN t ON a.sponsor_id = t.id WHERE t.level < 3)
    SELECT EXISTS (SELECT 1 FROM t WHERE id = $2 AND level < 3) AS ok`, [affId, nodeId]);
  return !!r?.ok;
}

export async function rankInfo(affId: number) {
  const cfg = await getConfig();
  const a = await one<{ rank: string; rank_rate_bps: number }>('SELECT rank, rank_rate_bps FROM affiliates WHERE id = $1', [affId]);
  const qual = await qualification(affId, cfg.qualificationDays);
  const idx = RANKS.indexOf((a?.rank || 'BRONZE') as never);
  const next = cfg.ranks[idx + 1] || null;
  const history = await q<{ from_rank: string | null; to_rank: string; rate_bps: number; basis: string; created_at: string }>(
    'SELECT from_rank, to_rank, rate_bps, basis, created_at FROM aff_rank_history WHERE affiliate_id = $1 ORDER BY created_at DESC LIMIT 30', [affId]);
  return { current: cfg.ranks[Math.max(0, idx)], rate: a?.rank_rate_bps ?? 2000, next, qual, history, cfg };
}

export async function ledger(affId: number, r: Range) {
  return q<{ created_at: string; account: string; amount_cents: number; memo: string; txn_id: string }>(
    `SELECT created_at, account, amount_cents, memo, txn_id FROM aff_ledger WHERE affiliate_id = $1 AND created_at BETWEEN $2::timestamptz AND $3::timestamptz ORDER BY id DESC LIMIT 500`, [affId, r.from, endOf(r.to)]);
}
export const withdrawals = (affId: number) => q<{ id: number; public_id: string; amount_cents: number; currency: string; status: string; destination_masked: string; reason: string | null; payout_ref: string | null; requested_at: string; completed_at: string | null }>(
  'SELECT id, public_id, amount_cents, currency, status, destination_masked, reason, payout_ref, requested_at, completed_at FROM aff_withdrawals WHERE affiliate_id = $1 ORDER BY requested_at DESC LIMIT 100', [affId]);

export async function leaderboard(month?: string) {
  const m = month && /^\d{4}-\d{2}$/.test(month) ? month : new Date().toISOString().slice(0, 7);
  return q<{ id: number; public_name: string; rank: string; sales: number; revenue: number }>(
    `SELECT a.id, a.public_name, a.rank, count(*)::int AS sales, COALESCE(sum(c.base_cents),0)::int AS revenue
       FROM aff_commissions c JOIN affiliates a ON a.id = c.affiliate_id JOIN orders o ON o.id = c.order_id
      WHERE c.level = 1 AND c.status NOT IN ('REVERSED','CANCELLED','UNDER_REVIEW') AND o.payment_status = 'PAID' AND a.leaderboard_opt_in AND a.status = 'ACTIVE'
        AND to_char(c.sale_at, 'YYYY-MM') = $1
      GROUP BY a.id ORDER BY revenue DESC, sales DESC LIMIT 10`, [m]);
}
export async function achievements(affId: number) {
  const r = await one<{ sales: number; revenue: number }>(`SELECT count(*)::int AS sales, COALESCE(sum(base_cents),0)::int AS revenue FROM aff_commissions
     WHERE affiliate_id = $1 AND level = 1 AND status IN ('AVAILABLE','PROCESSING','PAID','PENDING','RESERVED')`, [affId]);
  const s = r?.sales ?? 0, v = r?.revenue ?? 0;
  return [
    { key: 'first', label: 'First verified sale', done: s >= 1 }, { key: 's5', label: '5 verified sales', done: s >= 5 }, { key: 's10', label: '10 verified sales', done: s >= 10 },
    { key: 's25', label: '25 verified sales', done: s >= 25 }, { key: 's50', label: '50 verified sales', done: s >= 50 }, { key: 's100', label: '100 verified sales', done: s >= 100 },
    { key: 'r10k', label: '€10,000 verified revenue', done: v >= 1_000_000 }, { key: 'r50k', label: '€50,000 verified revenue', done: v >= 5_000_000 },
  ].map((x) => ({ ...x, sales: s, revenue: v }));
}
export const materials = (lang: string) => q<{ id: number; kind: string; title: string; body: string | null; url: string | null }>(
  `SELECT id, kind, title, body, url FROM aff_materials WHERE active AND (lang = $1 OR lang = 'all') ORDER BY sort_order, id`, [lang]);
export const robotsList = () => q<{ slug: string; name: string; price_cents: number }>('SELECT slug, name, price_cents FROM robots WHERE active ORDER BY sort_order, id');
export const appeals = (affId: number) => q<{ id: number; message: string; status: string; response: string | null; created_at: string }>('SELECT id, message, status, response, created_at FROM aff_appeals WHERE affiliate_id = $1 ORDER BY created_at DESC', [affId]);
export const restrictions = (affId: number) => q<{ signal: string; status: string; created_at: string; resolution: string | null }>(
  `SELECT signal, status, created_at, resolution FROM aff_risk_flags WHERE affiliate_id = $1 ORDER BY created_at DESC LIMIT 30`, [affId]);

export type Lock = { kind: 'INSTALL' | 'WINDOW' | 'HOLD' | 'FROZEN' | 'REVIEW' | 'NONE'; until: Date | null };
/** Pse një komision nuk mund të tërhiqet ende dhe deri kur. */
export function lockOf(c: { status: string; release_at: string; has_terms: boolean; activated_at: string | null; paid_at: string | null; sale_at: string }): Lock {
  if (c.status === 'FROZEN') return { kind: 'FROZEN', until: null };
  if (c.status === 'UNDER_REVIEW') return { kind: 'REVIEW', until: null };
  if (c.status !== 'PENDING') return { kind: 'NONE', until: null };
  const start = c.has_terms ? (c.activated_at ? new Date(c.activated_at) : null) : new Date(c.paid_at || c.sale_at);
  if (!start) return { kind: 'INSTALL', until: null };
  const win = new Date(start.getTime() + 72 * 3600_000), hold = new Date(c.release_at);
  return hold > win ? { kind: 'HOLD', until: hold } : { kind: 'WINDOW', until: win };
}
export async function upcoming(affId: number) {
  const r = await commissions(affId, { status: 'PENDING' }, 50);
  const extra = await commissions(affId, { status: 'FROZEN' }, 20);
  return [...r.rows, ...extra.rows];
}
