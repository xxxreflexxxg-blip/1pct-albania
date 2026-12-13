// Sfida e CAPTCHA-s për formularin e pjesëmarrjes (proof-of-work i nënshkruar nga serveri).
import { NextResponse } from 'next/server';
import { issueChallenge, publicBySlug, rateLimited, turnstileSiteKey } from '@/lib/giveaways';

export const dynamic = 'force-dynamic';
const ipOf = (req: Request) => (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';

export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const g = await publicBySlug(slug);
  if (!g) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (await rateLimited(ipOf(req), 'challenge', 60, 600)) return NextResponse.json({ error: 'Too many attempts. Please wait a few minutes.' }, { status: 429 });
  return NextResponse.json({ ...issueChallenge(g.id), turnstile: turnstileSiteKey() }, { headers: { 'Cache-Control': 'no-store' } });
}
