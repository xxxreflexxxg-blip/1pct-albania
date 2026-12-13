// Fëmijët e një nyje në pemën e rrjetit (vetëm brenda 3 niveleve të partnerit të kyçur; emra publikë, pa të dhëna private).
import { NextResponse } from 'next/server';
import { getCustomer } from '@/lib/customer-session';
import { q } from '@/lib/db';
import { inDownline, myAffiliate } from '@/lib/aff/queries';

export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const c = await getCustomer(); if (!c) return NextResponse.json({ error: 'auth' }, { status: 401 });
  const a = await myAffiliate(c.id); if (!a) return NextResponse.json({ error: 'auth' }, { status: 403 });
  const u = new URL(req.url);
  const parentRaw = u.searchParams.get('parent'); const page = Math.max(1, Number(u.searchParams.get('page')) || 1);
  const parent = parentRaw ? Number(parentRaw) : a.id;
  if (!Number.isInteger(parent)) return NextResponse.json({ error: 'bad' }, { status: 400 });
  let level = 1;
  if (parent !== a.id) {
    if (!(await inDownline(a.id, parent))) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const d = await q<{ l: number }>(`WITH RECURSIVE t AS (SELECT id, 1 AS l FROM affiliates WHERE sponsor_id = $1 UNION ALL SELECT x.id, t.l + 1 FROM affiliates x JOIN t ON x.sponsor_id = t.id WHERE t.l < 3) SELECT l FROM t WHERE id = $2`, [a.id, parent]);
    level = (d[0]?.l ?? 3) + 1;
  }
  if (level > 3) return NextResponse.json({ rows: [], more: false });
  const lim = 50;
  const rows = await q(`SELECT x.id, x.public_name, $2::int AS level, to_char(x.created_at, 'YYYY-MM') AS joined, CASE WHEN x.status = 'ACTIVE' THEN 'ACTIVE' ELSE 'INACTIVE' END AS status,
       (SELECT count(*)::int FROM aff_commissions c WHERE c.affiliate_id = x.id AND c.level = 1 AND c.status NOT IN ('REVERSED','CANCELLED')) AS sales,
       (SELECT COALESCE(sum(m.amount_cents),0)::int FROM aff_commissions m JOIN aff_commissions c2 ON c2.order_id = m.order_id AND c2.level = 1 AND c2.affiliate_id = x.id
          WHERE m.affiliate_id = $3 AND m.status NOT IN ('REVERSED','CANCELLED')) AS my_earned,
       EXISTS (SELECT 1 FROM aff_commissions c WHERE c.affiliate_id = x.id AND c.level = 1 AND c.status IN ('AVAILABLE','PROCESSING','PAID') AND c.sale_at > now() - interval '90 days') AS qualified,
       (SELECT count(*)::int FROM affiliates y WHERE y.sponsor_id = x.id) AS children
     FROM affiliates x WHERE x.sponsor_id = $1 ORDER BY x.created_at DESC LIMIT ${lim + 1} OFFSET ${(page - 1) * lim}`, [parent, level, a.id]);
  return NextResponse.json({ rows: rows.slice(0, lim), more: rows.length > lim }, { headers: { 'Cache-Control': 'no-store' } });
}
