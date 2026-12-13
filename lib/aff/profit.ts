// Motori i fitimit: kontributi real i çdo shitjeje pas taksave, tarifave, komisioneve, kostove dhe humbjeve nga rimbursimet.
import 'server-only';
import { q } from '../db';
import { refundCalc } from '../terms';
import type { AffConfig } from './config';

export type Costs = { processing_fee_bps: number; processing_fixed_cents: number; install_cents: number; support_cents: number; license_cents: number; tax_bps: number; other_cents: number; min_margin_bps: number };
export const ZERO: Costs = { processing_fee_bps: 0, processing_fixed_cents: 0, install_cents: 0, support_cents: 0, license_cents: 0, tax_bps: 0, other_cents: 0, min_margin_bps: 0 };

export function simulate(price: number, c: Costs, rates: { l1: number; l2: number; l3: number }) {
  const tax = Math.round((price * c.tax_bps) / 10000);
  const fee = Math.round((price * c.processing_fee_bps) / 10000) + c.processing_fixed_cents;
  const base = price - tax;
  const comm = [rates.l1, rates.l2, rates.l3].map((r) => Math.floor((base * r) / 10000));
  const costs = c.install_cents + c.support_cents + c.license_cents + c.other_cents;
  const contribution = price - tax - fee - comm.reduce((s, x) => s + x, 0) - costs;
  return { price, tax, fee, base, comm, costs, contribution, marginBps: price ? Math.round((contribution / price) * 10000) : 0 };
}

/** Kontrolli para publikimit: rasti më i keq (rangu më i lartë + nivelet aktive + fushata më e madhe) duhet të respektojë marzhin minimal të produktit. */
export async function productViolations(cfg: AffConfig) {
  const robots = await q<{ slug: string; name: string; price_cents: number } & Partial<Costs>>(
    `SELECT r.slug, r.name, r.price_cents, c.* FROM robots r LEFT JOIN robot_costs c ON c.robot_id = r.id WHERE r.active AND r.price_cents > 0`);
  const camp = await q<{ robot_slug: string | null; bonus_bps: number }>(`SELECT robot_slug, bonus_bps FROM aff_campaigns WHERE active AND ends_at > now()`);
  const out: string[] = [];
  for (const r of robots) {
    const p = cfg.products[r.slug];
    if (p?.excluded) continue;
    const bonus = Math.max(0, ...camp.filter((c) => !c.robot_slug || c.robot_slug === r.slug).map((c) => c.bonus_bps));
    const l1 = (p?.l1OverrideBps ?? Math.max(...cfg.ranks.map((x) => x.rateBps))) + bonus;
    const rates = { l1, l2: cfg.levels.l2.enabled ? cfg.levels.l2.rateBps : 0, l3: cfg.levels.l3.enabled ? cfg.levels.l3.rateBps : 0 };
    if (rates.l1 + rates.l2 + rates.l3 > cfg.maxTotalBps) out.push(`${r.name}: komisioni ${(rates.l1 + rates.l2 + rates.l3) / 100}% kalon kufirin.`);
    const costs = { ...ZERO, ...Object.fromEntries(Object.entries(r).filter(([k, v]) => k in ZERO && v != null)) } as Costs;
    const s = simulate(r.price_cents, costs, rates);
    if (costs.min_margin_bps > 0 && s.marginBps < costs.min_margin_bps) out.push(`${r.name}: marzhi në rastin më të keq ${(s.marginBps / 100).toFixed(1)}% < minimumi ${(costs.min_margin_bps / 100).toFixed(1)}%.`);
  }
  return out;
}

export type ProfitRow = { order_id: number; number: number; day: string; month: string; product: string; affiliate: string | null; campaign: string | null; status: string;
  revenue: number; tax: number; fee: number; comm: number; comm_l1: number; comm_l2: number; comm_l3: number; costs: number; refund_loss: number; contribution: number };

/** Kontributi për çdo shitje në periudhë (rimbursimet dhe komisionet e kthyera nuk numërohen dy herë). */
export async function profitRows(from: string, to: string): Promise<ProfitRow[]> {
  const rows = await q<{ id: number; number: number; created_at: string; amount_cents: number; payment_status: string; product: string; affiliate: string | null; campaign: string | null; install_status: string;
    l1: number; l2: number; l3: number } & Partial<Costs> & { acc_amount: number | null; installation_activated_at: string | null; activation_notified_at: string | null; refund_type: string | null; refund_requested_at: string | null;
    refund_taxes_cents: number | null; refund_work_cents: number | null; refund_manual_cents: number | null }>(
    `SELECT o.id, o.number, COALESCE(o.paid_at, o.created_at) AS created_at, o.amount_cents, o.payment_status, r.name AS product, a.public_name AS affiliate, o.aff_campaign AS campaign, o.install_status,
            COALESCE((SELECT sum(amount_cents) FROM aff_commissions c WHERE c.order_id = o.id AND c.level = 1 AND c.status NOT IN ('REVERSED','CANCELLED')),0)::int AS l1,
            COALESCE((SELECT sum(amount_cents) FROM aff_commissions c WHERE c.order_id = o.id AND c.level = 2 AND c.status NOT IN ('REVERSED','CANCELLED')),0)::int AS l2,
            COALESCE((SELECT sum(amount_cents) FROM aff_commissions c WHERE c.order_id = o.id AND c.level = 3 AND c.status NOT IN ('REVERSED','CANCELLED')),0)::int AS l3,
            rc.processing_fee_bps, rc.processing_fixed_cents, rc.install_cents, rc.support_cents, rc.license_cents, rc.tax_bps, rc.other_cents, rc.min_margin_bps,
            ta.amount_cents AS acc_amount, ta.installation_activated_at, ta.activation_notified_at, ta.refund_type, ta.refund_requested_at, ta.refund_taxes_cents, ta.refund_work_cents, ta.refund_manual_cents
       FROM orders o JOIN robots r ON r.id = o.robot_id LEFT JOIN robot_costs rc ON rc.robot_id = r.id LEFT JOIN affiliates a ON a.id = o.aff_affiliate_id
       LEFT JOIN LATERAL (SELECT * FROM terms_acceptances t WHERE t.order_id = o.id ORDER BY accepted_at DESC LIMIT 1) ta ON true
      WHERE o.payment_status IN ('PAID','REFUNDED') AND o.amount_cents > 0 AND o.is_sample = FALSE
        AND COALESCE(o.paid_at, o.created_at) BETWEEN $1::timestamptz AND $2::timestamptz ORDER BY COALESCE(o.paid_at, o.created_at)`, [from, to + 'T23:59:59.999Z']);
  return rows.map((o) => {
    const c = { ...ZERO, ...Object.fromEntries(Object.entries(o).filter(([k, v]) => k in ZERO && v != null)) } as Costs;
    const refunded = o.payment_status === 'REFUNDED'
      ? (o.acc_amount != null ? (refundCalc({ amount_cents: o.acc_amount, installation_activated_at: o.installation_activated_at, activation_notified_at: o.activation_notified_at, refund_type: o.refund_type as never, refund_requested_at: o.refund_requested_at, refund_taxes_cents: o.refund_taxes_cents ?? 0, refund_work_cents: o.refund_work_cents, refund_manual_cents: o.refund_manual_cents }).refund ?? o.amount_cents) : o.amount_cents)
      : 0;
    const revenue = o.amount_cents;
    const kept = revenue - refunded;
    const tax = Math.round((kept * c.tax_bps) / 10000);
    const fee = Math.round((revenue * c.processing_fee_bps) / 10000) + c.processing_fixed_cents; // tarifat e procesimit zakonisht nuk kthehen
    const costs = (o.install_status === 'DONE' || o.payment_status === 'PAID' ? c.install_cents : 0) + c.support_cents + c.license_cents + c.other_cents;
    const comm = o.l1 + o.l2 + o.l3;
    const contribution = revenue - refunded - tax - fee - comm - costs;
    return { order_id: o.id, number: o.number, day: new Date(o.created_at).toISOString().slice(0, 10), month: new Date(o.created_at).toISOString().slice(0, 7), product: o.product, affiliate: o.affiliate,
      campaign: o.campaign, status: o.payment_status, revenue, tax, fee, comm, comm_l1: o.l1, comm_l2: o.l2, comm_l3: o.l3, costs, refund_loss: refunded, contribution };
  });
}
export function groupProfit(rows: ProfitRow[], key: 'product' | 'affiliate' | 'campaign' | 'day' | 'month') {
  const m = new Map<string, { key: string; n: number; revenue: number; comm: number; refund_loss: number; contribution: number }>();
  for (const r of rows) {
    const k = (r[key] as string | null) || '— (organic)';
    const g = m.get(k) || { key: k, n: 0, revenue: 0, comm: 0, refund_loss: 0, contribution: 0 };
    g.n++; g.revenue += r.revenue; g.comm += r.comm; g.refund_loss += r.refund_loss; g.contribution += r.contribution; m.set(k, g);
  }
  return [...m.values()].sort((a, b) => b.revenue - a.revenue);
}
