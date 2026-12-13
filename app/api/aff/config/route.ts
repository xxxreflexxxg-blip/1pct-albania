// Rregullat publike të programit (për faqen /affiliate dhe kalkulatorin). Pa të dhëna private.
import { NextResponse } from 'next/server';
import { getConfig } from '@/lib/aff/config';
import { robotsList } from '@/lib/aff/queries';

export const dynamic = 'force-dynamic';
export async function GET() {
  const c = await getConfig();
  const robots = (await robotsList()).filter((r) => r.price_cents > 0 && !c.products[r.slug]?.excluded);
  return NextResponse.json({
    enabled: c.programEnabled, l2: c.levels.l2.enabled ? c.levels.l2.rateBps : 0, l3: c.levels.l3.enabled ? c.levels.l3.rateBps : 0,
    l2Planned: c.levels.l2.rateBps, l3Planned: c.levels.l3.rateBps, ranks: c.ranks, maxTotalBps: c.maxTotalBps, pendingDays: c.pendingDays, reserveBps: c.reserveBps, reserveDays: c.reserveDays,
    minWithdrawalCents: c.minWithdrawalCents, attributionDays: c.attributionDays, qualificationDays: c.qualificationDays, taxBps: c.taxBps, robots,
  }, { headers: { 'Cache-Control': 'public, max-age=60' } });
}
