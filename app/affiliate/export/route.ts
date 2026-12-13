// Raporte CSV për partnerin (vetëm të dhënat e veta).
import { getCustomer } from '@/lib/customer-session';
import * as Q from '@/lib/aff/queries';

export const dynamic = 'force-dynamic';
const cell = (v: unknown) => {
  let s = v == null ? '' : String(v);
  if (/^[=+@\t\r]/.test(s) || /^-(?![\d.])/.test(s)) s = "'" + s; // mbrojtje nga formulat në Excel, pa prishur numrat negativë
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows: unknown[][]) => rows.map((r) => r.map(cell).join(',')).join('\n');
const money = (c: number) => (c / 100).toFixed(2);

export async function GET(req: Request) {
  const c = await getCustomer(); if (!c) return new Response('Unauthorized', { status: 401 });
  const a = await Q.myAffiliate(c.id); if (!a) return new Response('Forbidden', { status: 403 });
  const u = new URL(req.url); const sp = Object.fromEntries(u.searchParams);
  let body = '', name = 'report';
  if (sp.type === 'commissions') {
    const rows: unknown[][] = [['commission_id', 'order', 'product', 'sale_date', 'level', 'rate_percent', 'commissionable_eur', 'commission_eur', 'currency', 'status', 'release_date', 'reserve_eur', 'note']];
    for (let page = 1; page < 200; page++) {
      const r = await Q.commissions(a.id, { ...sp, page: String(page) }, 500);
      for (const x of r.rows) rows.push([x.public_id, 'GG-' + x.number, x.product, x.sale_at, x.level, x.rate_bps / 100, money(x.base_cents), money(x.amount_cents), x.currency, x.status, x.release_at, money(x.reserve_cents), x.note]);
      if (!r.more) break;
    }
    body = csv(rows); name = 'commissions';
  } else if (sp.type === 'ledger') {
    const r = Q.parseRange(sp, 365);
    const rows = await Q.ledger(a.id, r);
    body = csv([['date', 'balance', 'amount_eur', 'description', 'transaction'], ...rows.map((x) => [x.created_at, x.account.split(':')[2], money(x.amount_cents), x.memo, x.txn_id])]); name = 'ledger';
  } else if (sp.type === 'withdrawals') {
    const rows = await Q.withdrawals(a.id);
    body = csv([['withdrawal_id', 'requested', 'amount_eur', 'destination', 'status', 'reference', 'completed'], ...rows.map((w) => [w.public_id, w.requested_at, money(w.amount_cents), w.destination_masked, w.status, w.payout_ref, w.completed_at])]); name = 'withdrawals';
  } else return new Response('Bad request', { status: 400 });
  return new Response('﻿' + body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="1pct-${name}-${new Date().toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store' } });
}
