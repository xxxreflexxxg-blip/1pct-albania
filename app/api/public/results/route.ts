// Lexohet nga faqja publike: robotët aktivë, çmimet dhe rezultatet.
import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { corsHeaders } from '@/lib/cors';
import { NETWORKS, getSettings } from '@/lib/settings';
import { whopCompanyId, whopEnabled } from '@/lib/whop';
import { TERMS_VERSION } from '@/lib/terms';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const robots = await q(`SELECT slug, name, entries, pair, price_cents, currency, image_url, (whop_plan_id IS NOT NULL OR pay_link_pok IS NOT NULL) AS has_whop, (pay_link_crypto IS NOT NULL) AS has_crypto
                          FROM robots WHERE active ORDER BY sort_order`);
  const results = await q(`SELECT r.slug, x.period, x.source, x.return_pct::float AS return_pct, x.max_dd_pct::float AS max_dd_pct, x.trades, x.win_pct::float AS win_pct,
                                  x.lot, x.from_date, x.to_date, x.verify_url, x.updated_at
                           FROM results x JOIN robots r ON r.id = x.robot_id WHERE r.active`);
  const st = await getSettings();
  if (whopEnabled() && (await whopCompanyId())) for (const r of robots as { has_whop?: boolean }[]) r.has_whop = true;
  // në faqe shfaqet vetëm USDT TRC20 (konfirmohet automatikisht)
  const networks = NETWORKS.filter((n) => n === 'TRC20' && (st[`wallet_${n}`] || '').trim());
  return NextResponse.json({ robots, results, networks, termsVersion: TERMS_VERSION }, { headers: { ...corsHeaders(req.headers.get('origin')), 'Cache-Control': 's-maxage=60, stale-while-revalidate=300' } });
}
