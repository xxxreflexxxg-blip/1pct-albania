// Regjistrimi në giveaway: validim në server, CAPTCHA, kufi kërkesash, dublikatat (edhe në databazë), biletë unike.
import { NextResponse } from 'next/server';
import { checkChallenge, checkTurnstile, enterGiveaway, publicBySlug, rateLimited } from '@/lib/giveaways';
import { emailEnabled, sendEmail } from '@/lib/terms-notify';
import { siteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';
const ipOf = (req: Request) => (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
const bad = (message: string, status = 400, extra: Record<string, unknown> = {}) => NextResponse.json({ ok: false, message, ...extra }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  // vetëm nga faqja jonë (jo formularë të huaj)
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (origin && host && new URL(origin).host !== host) return bad('Invalid request.', 403);
  const ip = ipOf(req);
  if (await rateLimited(ip, 'enter', 8, 40)) return bad('Too many attempts from your network. Please wait a few minutes and try again.', 429);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return bad('Invalid request.'); }
  const s = (k: string, max = 300) => String(b[k] ?? '').slice(0, max);
  const g = await publicBySlug(slug);
  if (!g) return bad('This giveaway does not exist.', 404);
  const ch = await checkChallenge(s('challenge', 600), s('solution', 20), g.id);
  if (!ch.ok) return bad('Security check failed or expired. Please try again.', 400, { retryCaptcha: true });
  if (!(await checkTurnstile(s('turnstile', 3000), ip))) return bad('Please complete the security check.', 400, { retryCaptcha: true });

  const r = await enterGiveaway({ slug, name: s('name', 120), email: s('email', 260), telegram: s('telegram', 80), agree: b.agree === true, ip, ua: req.headers.get('user-agent') || '', challengeAgeMs: ch.ageMs, honeypot: s('website', 200) });
  if (!r.ok) return bad(r.message, r.code === 'NOT_FOUND' ? 404 : r.code.startsWith('DUP') ? 409 : 400, { code: r.code, field: r.field });

  if (emailEnabled()) {
    const site = siteUrl();
    const body = r.pending
      ? `Hi ${r.name.split(' ')[0]},\n\nThanks for entering "${r.title}". Your ticket is ${r.ticket}.\n\nPlease confirm your email to activate your entry (only confirmed entries take part in the draw):\n${site}/giveaways/verify?t=${r.verifyToken}\n\nIf you did not enter, ignore this email.\n\n1% Albania`
      : `Hi ${r.name.split(' ')[0]},\n\nYou're officially entered in "${r.title}"! 🎉\nYour ticket: ${r.ticket}\n\nEvery participant has an equal chance. The winner is picked at random and announced on ${site}/giveaways/${slug}.\n\nGood luck!\n1% Albania`;
    await sendEmail(r.email, r.pending ? `Confirm your giveaway entry — ${r.ticket}` : `You're entered! Ticket ${r.ticket}`, body).catch(() => {});
  }
  return NextResponse.json({ ok: true, ticket: r.ticket, pending: r.pending && emailEnabled() }, { headers: { 'Cache-Control': 'no-store' } });
}
