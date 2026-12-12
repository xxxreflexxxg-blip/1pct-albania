// Faqja e pagesës pyet këtu nëse pagesa u konfirmua (Whop ose TRC20), dhe rikthen porosinë pas Whop-it.
import { NextResponse } from 'next/server';
import { one } from '@/lib/db';
import { checkTrc20 } from '@/lib/trc20';
import { supportChatUrl, supportUsername, botStartUrl } from '@/lib/telegram';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const key = sp.get('key') || '';
  const en = sp.get('lang') !== 'sq';
  if (!/^[0-9a-f]{24}$/.test(key)) return NextResponse.json({ error: 'Kod i pavlefshëm' }, { status: 400 });
  const sel = `SELECT o.id, o.number, o.customer_name, o.customer_telegram, o.payment_method, o.payment_status, o.crypto_network, o.account_status, o.delivery_method, o.customer_id, o.payment_failed_at, r.name AS robot, r.slug
               FROM orders o JOIN robots r ON r.id = o.robot_id WHERE o.telegram_token = $1`;
  let o = await one<{ id: number; number: number; customer_name: string; customer_telegram: string; payment_method: string; payment_status: string; crypto_network: string | null; account_status: string | null; delivery_method: string | null; customer_id: number | null; payment_failed_at: string | null; robot: string; slug: string }>(sel, [key]);
  if (!o) return NextResponse.json({ error: 'Porosia nuk u gjet' }, { status: 404 });
  if (o.payment_status !== 'PAID' && o.payment_method === 'CRYPTO' && o.crypto_network === 'TRC20') {
    await checkTrc20().catch(() => {});
    o = (await one<typeof o>(sel, [key]))!;
  }
  const sup = await supportUsername();
  const paid = o.payment_status === 'PAID';
  const firstMsg = en
    ? `Hi! My order: GG-${o.number} (${o.robot}).${paid ? ' Payment confirmed.' : ' I just sent the payment.'}`
    : `Përshëndetje! Porosia ime: GG-${o.number} (${o.robot}).${paid ? ' Pagesa u konfirmua.' : ' Sapo dërgova pagesën.'}`;
  return NextResponse.json({
    order: `GG-${o.number}`, status: o.payment_status, paid: o.payment_status === 'PAID', method: o.payment_method,
    name: o.customer_name, telegram: o.customer_telegram, robot: o.slug, supportTg: sup ? '@' + sup : null, firstMsg,
    telegramUrl: sup ? supportChatUrl(sup, firstMsg) : await botStartUrl(key),
    account: { state: o.account_status, delivery: o.delivery_method, botUrl: o.delivery_method === 'TELEGRAM' ? await botStartUrl(key) : null },
    failed: !!o.payment_failed_at && o.payment_status === 'PENDING',
  }, { headers: { 'Cache-Control': 'no-store' } });
}
