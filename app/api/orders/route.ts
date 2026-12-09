// Faqja publike thërret këtë kur klienti shtyp "Vazhdo te pagesa" (ose dërgon MT5 ID për FREE).
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createOrder } from '@/lib/orders';
import { one } from '@/lib/db';
import { corsHeaders } from '@/lib/cors';

export const dynamic = 'force-dynamic';

const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now(); const arr = (hits.get(ip) || []).filter((t) => now - t < 10 * 60_000);
  arr.push(now); hits.set(ip, arr);
  return arr.length > 10; // max 10 porosi / 10 min nga e njëjta IP
}

const Body = z.object({
  robot: z.string().min(1).max(60),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  telegram: z.string().trim().min(2).max(100),
  method: z.enum(['POK', 'CRYPTO', 'FREE']).default('POK'),
  mt5: z.string().trim().regex(/^\d{4,15}$/).optional(),
});

export async function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req.headers.get('origin')) });
}

export async function POST(req: Request) {
  const h = corsHeaders(req.headers.get('origin'));
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  if (limited(ip)) return NextResponse.json({ error: 'Shumë kërkesa. Provo pas pak minutash.' }, { status: 429, headers: h });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'Të dhëna të pavlefshme', details: parsed.error.flatten().fieldErrors }, { status: 400, headers: h });
  const b = parsed.data;
  try {
    const o = await createOrder({ robotSlug: b.robot, name: b.name, email: b.email, telegram: b.telegram, mt5Id: b.mt5 ?? null, method: b.method, source: 'WEB' });
    const r = await one<{ pay_link_pok: string | null; pay_link_crypto: string | null; price_cents: number }>('SELECT pay_link_pok, pay_link_crypto, price_cents FROM robots WHERE slug = $1', [b.robot]);
    const bot = process.env.TELEGRAM_BOT_USERNAME;
    return NextResponse.json({
      order: `GG-${o.number}`,
      payUrl: o.method === 'FREE' ? null : o.method === 'CRYPTO' ? r?.pay_link_crypto ?? null : r?.pay_link_pok ?? null,
      telegramUrl: bot ? `https://t.me/${bot}?start=${o.token}` : null,
    }, { status: 201, headers: h });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400, headers: h });
  }
}
