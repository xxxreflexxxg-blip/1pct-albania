// Registron një klikim në linkun e partnerit dhe vendos atribuimin (i pari i vlefshëm fiton, 30 ditë).
// Mbrojtje: vetëm nga faqja jonë (same-origin, jo në iframe), vetëm pas veprimit të shfletuesit, pa ridrejtime të detyruara.
import { NextResponse } from 'next/server';
import { cookies, headers } from 'next/headers';
import { randomBytes } from 'crypto';
import { z } from 'zod';
import { hashId } from '@/lib/crypto-box';
import { recordClick } from '@/lib/aff/engine';
import { getCustomer } from '@/lib/customer-session';

export const dynamic = 'force-dynamic';
const VID_COOKIE = 'gg_vid';
const Body = z.object({ code: z.string().min(3).max(20), c: z.string().max(40).optional(), p: z.string().max(40).optional(), landing: z.string().max(120).optional(), ref: z.string().max(300).optional(), top: z.literal(true) });

export async function POST(req: Request) {
  const h = await headers();
  // cookie stuffing: pranohen vetëm thirrjet nga vetë faqja jonë, në dritaren kryesore
  if (h.get('sec-fetch-site') && h.get('sec-fetch-site') !== 'same-origin') return NextResponse.json({ ok: false }, { status: 403 });
  if (h.get('sec-fetch-dest') && !['empty'].includes(h.get('sec-fetch-dest')!)) return NextResponse.json({ ok: false }, { status: 403 });
  let b: z.infer<typeof Body>;
  try { b = Body.parse(await req.json()); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const jar = await cookies();
  let vid = jar.get(VID_COOKIE)?.value;
  if (!vid || !/^[A-Za-z0-9_-]{20,40}$/.test(vid)) vid = randomBytes(18).toString('base64url');
  const ip = (h.get('x-forwarded-for') || '').split(',')[0].trim();
  let refHost: string | null = null; try { refHost = b.ref ? new URL(b.ref).host : null; } catch {}
  const me = await getCustomer();
  const r = await recordClick({ code: b.code, visitorId: vid, campaign: b.c ?? null, product: b.p ?? null, landing: b.landing ?? null, refererHost: refHost, ipHash: ip ? hashId('ip:' + ip) : null, ua: h.get('user-agent') || '', viewerCustomerId: me?.id ?? null });
  const res = NextResponse.json({ ok: r.ok });
  // cookie i nevojshëm funksionalisht (vetëm një ID e rastësishme, pa të dhëna personale); 30 ditë
  res.cookies.set(VID_COOKIE, vid, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30 });
  return res;
}
