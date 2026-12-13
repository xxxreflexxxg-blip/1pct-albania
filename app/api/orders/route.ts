// Faqja publike thërret këtë kur klienti shtyp "Vazhdo te pagesa" (ose dërgon MT5 ID për FREE).
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createOrder, logEvent } from '@/lib/orders';
import { one, q } from '@/lib/db';
import { corsHeaders } from '@/lib/cors';
import { NETWORKS, NETWORK_INFO, getSettings, usdtAmount, type Network } from '@/lib/settings';
import { botStartUrl, supportChatUrl, supportUsername } from '@/lib/telegram';
import { TERMS_VERSION, recordAcceptance } from '@/lib/terms';
import { getCustomer } from '@/lib/customer-session';
import { bindOrder } from '@/lib/aff/engine';
import { cookies } from 'next/headers';
import { ACCOUNT_EXISTS_MSG, findCustomerByEmail } from '@/lib/accounts';
import { createCheckout, parsePlanId, whopCompanyId, whopEnabled, type WhopPlan } from '@/lib/whop';

export const dynamic = 'force-dynamic';

const Body = z.object({
  robot: z.string().min(1).max(60),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  telegram: z.string().trim().min(2).max(100),
  method: z.enum(['WHOP', 'POK', 'CRYPTO', 'FREE']).default('WHOP'),
  network: z.enum(NETWORKS).optional(),
  mt5: z.string().trim().regex(/^\d{4,15}$/).optional(),
  website: z.string().optional(),
  lang: z.enum(['en', 'sq']).optional(),
  delivery: z.enum(['EMAIL', 'TELEGRAM']).optional(), // si i merr klienti udhëzimet e llogarisë
  // pranimi i kushteve: i detyrueshëm për çdo blerje me pagesë
  terms: z.object({ accepted: z.literal(true), version: z.string().max(20) }).optional(), // kurth për botët: fushë e fshehur që njerëzit nuk e shohin
});

export async function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req.headers.get('origin')) });
}

/** Shumë unike në USDT: p.sh. 594.37, që asnjë porosi tjetër e hapur të mos ketë të njëjtën. */
async function uniqueAmount(base: number, net: string) {
  const taken = new Set((await q<{ c: string }>(
    `SELECT crypto_amount::text AS c FROM orders WHERE crypto_network = $1 AND tx_hash IS NULL AND crypto_amount IS NOT NULL
       AND (payment_status = 'PENDING' OR (payment_status = 'CANCELLED' AND auto_cancelled)) AND created_at > now() - interval '7 days'`, [net])).map((r) => Number(r.c).toFixed(2)));
  for (let i = 0; i < 60; i++) {
    const v = (base + (1 + Math.floor(Math.random() * 99)) / 100).toFixed(2);
    if (!taken.has(v)) return Number(v);
  }
  for (let c = 1; c < 100; c++) { const v = (base + c / 100).toFixed(2); if (!taken.has(v)) return Number(v); }
  return Number((base + 1 + Math.floor(Math.random() * 99) / 100).toFixed(2));
}

export async function POST(req: Request) {
  const h = corsHeaders(req.headers.get('origin'));
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'Të dhëna të pavlefshme', details: parsed.error.flatten().fieldErrors }, { status: 400, headers: h });
  const b = parsed.data;
  if (b.website) return NextResponse.json({ error: 'Kërkesa u refuzua.' }, { status: 400, headers: h });
  if (b.method === 'POK') b.method = 'WHOP';
  // llogaria: klient i kyçur → email-i merret nga llogaria; mysafir me email ekzistues → duhet të hyjë fillimisht
  const me = await getCustomer();
  if (me) { b.email = me.email; }
  else if (b.method !== 'FREE') {
    const ex = await findCustomerByEmail(b.email);
    if (ex) return NextResponse.json({ error: ACCOUNT_EXISTS_MSG, code: 'ACCOUNT_EXISTS' }, { status: 409, headers: h });
  }
  if (b.method !== 'FREE') {
    if (!b.terms || b.terms.accepted !== true) return NextResponse.json({ error: 'Duhet të pranosh kushtet e shërbimit dhe të rimbursimit para pagesës.', code: 'TERMS_REQUIRED' }, { status: 400, headers: h });
    if (b.terms.version !== TERMS_VERSION) return NextResponse.json({ error: 'Kushtet e shërbimit janë përditësuar. Rifresko faqen dhe lexoji përsëri.', code: 'TERMS_OUTDATED' }, { status: 409, headers: h });
  }

  // kufij kundër spam-it
  const recent = await one<{ n: number }>(`SELECT count(*)::int AS n FROM orders WHERE client_ip = $1 AND created_at > now() - interval '1 hour'`, [ip]);
  if ((recent?.n ?? 0) >= 5) return NextResponse.json({ error: 'Shumë porosi nga e njëjta lidhje. Provo pas pak, ose na shkruaj në Telegram.' }, { status: 429, headers: h });
  const open = await one<{ n: number }>(
    `SELECT count(*)::int AS n FROM orders WHERE payment_status = 'PENDING' AND created_at > now() - interval '48 hours'
       AND (lower(customer_email) = lower($1) OR lower(customer_telegram) = lower($2))`, [b.email, b.telegram.startsWith('@') ? b.telegram : '@' + b.telegram]);
  if ((open?.n ?? 0) >= 3) return NextResponse.json({ error: 'Ke tashmë disa porosi të papaguara. Përfundo njërën prej tyre ose na shkruaj në Telegram.' }, { status: 429, headers: h });

  try {
    const r = await one<{ id: number; slug: string; name: string; whop_plan_id: string | null; whop_product_id: string | null; pay_link_pok: string | null; pay_link_crypto: string | null; price_cents: number; currency: string }>(
      'SELECT id, slug, name, whop_plan_id, whop_product_id, pay_link_pok, pay_link_crypto, price_cents, currency FROM robots WHERE slug = $1 AND active', [b.robot]);
    if (!r) throw new Error('Roboti nuk u gjet');

    let crypto: { network: Network; amount: number; address: string } | null = null;
    if (b.method === 'CRYPTO' && r.price_cents > 0) {
      const net = b.network || 'TRC20';
      if (net !== 'TRC20') return NextResponse.json({ error: 'Për USDT pranojmë vetëm rrjetin TRC20.' }, { status: 400, headers: h });
      const st = await getSettings();
      const address = (st[`wallet_${net}`] || '').trim();
      if (!address) return NextResponse.json({ error: `Pagesa me ${NETWORK_INFO[net].label} nuk është aktive për momentin. Zgjidh një rrjet tjetër.` }, { status: 400, headers: h });
      crypto = { network: net, amount: await uniqueAmount(usdtAmount(r.price_cents, Number(st.usdt_rate || '1')), net), address };
    }
    const plan = r.whop_plan_id || parsePlanId(r.pay_link_pok);
    const company = whopEnabled() ? await whopCompanyId() : '';
    const wplan: WhopPlan | null = plan ? { planId: plan, companyId: company || undefined }
      : company ? { companyId: company, priceCents: r.price_cents, currency: r.currency || 'EUR', robotId: r.id, robotName: r.name, productId: r.whop_product_id } : null;
    if (b.method === 'WHOP' && r.price_cents > 0 && !(wplan && whopEnabled()) && !r.pay_link_pok) {
      return NextResponse.json({ error: 'Pagesa me kartë nuk është aktive për këtë robot. Zgjidh USDT ose na shkruaj në Telegram.' }, { status: 400, headers: h });
    }

    const o = await createOrder({ robotSlug: b.robot, name: b.name, email: b.email, telegram: b.telegram, mt5Id: b.mt5 ?? null, method: b.method, source: 'WEB', crypto, ip });
    // atribuimi i partnerit lidhet në server para pagesës (nuk ndikohet nga parametrat e checkout-it)
    await bindOrder(o.id, (await cookies()).get('gg_vid')?.value || null, me?.id ?? null).catch((e) => console.error('[aff bind]', e.message));
    await q('UPDATE orders SET customer_id = $2, delivery_method = $3, customer_lang = $4, account_status = $5 WHERE id = $1',
      [o.id, me ? me.id : null, me ? null : b.delivery || 'EMAIL', b.lang === 'sq' ? 'sq' : 'en', me ? 'LINKED' : 'GUEST']);

    // pranimi ruhet PARA se të krijohet linku i pagesës; pa të porosia nuk vazhdon
    if (o.method !== 'FREE') {
      try {
        await recordAcceptance({ orderId: o.id, name: b.name, email: b.email, product: r.name, amountCents: o.price_cents, currency: r.currency || 'EUR',
          cryptoAmount: crypto ? crypto.amount : null, method: o.method, ip, userAgent: req.headers.get('user-agent'), lang: b.lang || 'en' });
      } catch (e) {
        await q('DELETE FROM orders WHERE id = $1', [o.id]).catch(() => {});
        throw e;
      }
    }

    // Whop: checkout i veçantë për këtë porosi → konfirmim automatik
    let payUrl: string | null = null, auto = false;
    if (o.method === 'WHOP') {
      payUrl = r.pay_link_pok || (plan ? `https://whop.com/checkout/${plan}` : null);
      if (wplan && whopEnabled()) {
        const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
        const proto = req.headers.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https');
        try {
          const ch = await createCheckout(wplan, { order_key: o.token, order: `GG-${o.number}` }, `${proto}://${host}/pagesa?porosia=${o.token}`);
          await q('UPDATE orders SET whop_checkout_id = $2 WHERE id = $1', [o.id, ch.id]);
          payUrl = ch.url; auto = true;
        } catch (e) {
          await logEvent(o.id, 'NOTE', 'Checkout-i i Whop nuk u krijua (' + (e as Error).message + '). U përdor linku i zakonshëm.', null);
        }
      }
    }

    const sup = await supportUsername();
    const en = b.lang !== 'sq';
    const firstMsg = b.method === 'FREE'
      ? (en ? `Hi! My request for GG BOT FREE: GG-${o.number}. MT5 ID: ${b.mt5 || ''}` : `Përshëndetje! Kërkesa ime për GG BOT FREE: GG-${o.number}. MT5 ID: ${b.mt5 || ''}`)
      : (en ? `Hi! My order: GG-${o.number} (${r.name}). I just sent the payment.` : `Përshëndetje! Porosia ime: GG-${o.number} (${r.name}). Sapo dërgova pagesën.`);
    return NextResponse.json({
      order: `GG-${o.number}`,
      supportTg: sup ? '@' + sup : null,
      firstMsg,
      account: me ? { signedIn: true, email: me.email } : { signedIn: false, delivery: b.delivery || 'EMAIL', botUrl: b.delivery === 'TELEGRAM' ? await botStartUrl(o.token) : null },
      key: o.token, // për foton e pagesës dhe kontrollin e statusit të kësaj porosie
      payUrl: o.method === 'WHOP' ? payUrl : o.method === 'CRYPTO' && !crypto ? r.pay_link_crypto : null,
      auto: auto || (crypto?.network === 'TRC20'), // pagesa konfirmohet vetë
      crypto: crypto && { network: crypto.network, label: NETWORK_INFO[crypto.network].label, chain: NETWORK_INFO[crypto.network].chain, amount: crypto.amount.toFixed(2), currency: 'USDT', address: crypto.address },
      telegramUrl: sup ? supportChatUrl(sup, firstMsg) : await botStartUrl(o.token),
    }, { status: 201, headers: h });
  } catch (e) {
    const msg = (e as Error).message;
    // mesazhet tona shkojnë te klienti; gabimet e brendshme (databaza etj.) jo
    if (msg === 'Roboti nuk u gjet') return NextResponse.json({ error: msg }, { status: 400, headers: h });
    console.error('[orders]', msg);
    return NextResponse.json({ error: 'Porosia nuk u regjistrua. Provo përsëri pas pak.' }, { status: 500, headers: h });
  }
}
