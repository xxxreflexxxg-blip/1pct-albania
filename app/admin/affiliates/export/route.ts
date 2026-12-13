// Raport i pagesave për partnerët (CSV), për rakordim me bankën/portofolin. Vetëm pronari.
import { requireOwner } from '@/lib/auth';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';
const cell = (v: unknown) => { let s = v == null ? '' : String(v); if (/^[=+@\t\r]/.test(s) || /^-(?![\d.])/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export async function GET() {
  await requireOwner();
  const rows = await q<Record<string, unknown>>(`SELECT w.public_id, a.public_name, a.code, w.amount_cents, w.currency, w.method, w.destination_masked, w.status, w.payout_ref, w.requested_at, w.completed_at, u.name AS reviewer
     FROM aff_withdrawals w JOIN affiliates a ON a.id = w.affiliate_id LEFT JOIN users u ON u.id = w.reviewed_by ORDER BY w.requested_at DESC`);
  const head = ['withdrawal_id', 'partner', 'code', 'amount_eur', 'currency', 'method', 'destination', 'status', 'reference', 'requested', 'completed', 'reviewer'];
  const body = [head, ...rows.map((r) => [r.public_id, r.public_name, r.code, (Number(r.amount_cents) / 100).toFixed(2), r.currency, r.method, r.destination_masked, r.status, r.payout_ref, r.requested_at, r.completed_at, r.reviewer])].map((r) => r.map(cell).join(',')).join('\n');
  return new Response('﻿' + body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="partner-payouts-${new Date().toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store' } });
}
