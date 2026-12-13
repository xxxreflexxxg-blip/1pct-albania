// Numëruesi live i pjesëmarrësve (vetëm numri, pa të dhëna personale).
import { NextResponse } from 'next/server';
import { participantCount, phaseOf, publicBySlug } from '@/lib/giveaways';

export const dynamic = 'force-dynamic';
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const g = await publicBySlug((await ctx.params).slug);
  if (!g) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ participants: await participantCount(g.id), phase: phaseOf(g) }, { headers: { 'Cache-Control': 'public, max-age=5, s-maxage=5' } });
}
