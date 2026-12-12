// Faqja publike thërret këtë kur klienti shtyp "Vazhdo te pagesa" (ose dërgon MT5 ID për FREE).
import { botStartUrl, supportChatUrl, supportUsername } from '@/lib/telegram';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createOrder } from '@/lib/orders';
import { one } from '@/lib/db';
import { corsHeaders } from '@/lib/cors';
import { NETWORKS, NETWORK_INFO, getSettings, usdtAmount, type Network } from '@/lib/settings';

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
  network: z.enum(NETWORKS).optional(),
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
    const r = await one<{ pay_link_pok: string | null; pay_link_crypto: string | null; price_cents: number }>('SELECT pay_link_pok, pay_link_crypto, price_cents FROM robots WHERE slug = $1 AND active', [b.robot]);
    if (!r) throw new Error('Roboti nuk u gjet');

    let crypto: { network: Network; amount: number; address: string } | null = null;
    if (b.method === 'CRYPTO' && r.price_cents > 0) {
      const net = b.network || 'TRC20';
      const st = await getSettings();
      const address = (st[`wallet_${net}`] || '').trim();
      if (!address) return NextResponse.json({ error: `Pagesa me ${NETWORK_INFO[net].label} nuk është aktive për momentin. Zgjidh një rrjet tjetër.` }, { status: 400, headers: h });
      crypto = { network: net, amount: usdtAmount(r.price_cents, Number(st.usdt_rate || '1')), address };
    }

    const o = await createOrder({ robotSlug: b.robot, name: b.name, email: b.email, telegram: b.telegram, mt5Id: b.mt5 ?? null, method: b.method, source: 'WEB', crypto });
    const sup = await supportUsername();
    const rname = await one<{ name: string }>('SELECT name FROM robots WHERE slug = $1', [b.robot]);
    const firstMsg = b.method === 'FREE'
      ? `Përshëndetje! Kërkesa ime për GG BOT FREE: GG-${o.number}. MT5 ID: ${b.mt5 || ''}`
      : `Përshëndetje! Porosia ime: GG-${o.number} (${rname?.name || ''}). Sapo dërgova pagesën.`;
    return NextResponse.json({
      order: `GG-${o.number}`,
      supportTg: sup ? '@' + sup : null,
      firstMsg,
      key: o.token, // përdoret vetëm për të dërguar hash-in e transaksionit për këtë porosi
      payUrl: o.method === 'POK' ? r.pay_link_pok : o.method === 'CRYPTO' && !crypto ? r.pay_link_crypto : null,
      crypto: crypto && { network: crypto.network, label: NETWORK_INFO[crypto.network].label, chain: NETWORK_INFO[crypto.network].chain, amount: crypto.amount, currency: 'USDT', address: crypto.address },
      telegramUrl: sup ? supportChatUrl(sup, firstMsg) : await botStartUrl(o.token),
    }, { status: 201, headers: h });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400, headers: h });
  }
}
