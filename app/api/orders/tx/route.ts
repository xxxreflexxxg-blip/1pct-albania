// Klienti dërgon hash-in (TXID) e pagesës USDT. Porosia mbetet "Në pritje" derisa ta konfirmojë stafi.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { one } from '@/lib/db';
import { logEvent } from '@/lib/orders';
import { corsHeaders } from '@/lib/cors';
import { NETWORK_INFO, type Network } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req.headers.get('origin')) });
}

export async function POST(req: Request) {
  const h = corsHeaders(req.headers.get('origin'));
  const p = z.object({ key: z.string().regex(/^[0-9a-f]{24}$/), tx: z.string().trim().min(10).max(120) }).safeParse(await req.json().catch(() => ({})));
  if (!p.success) return NextResponse.json({ error: 'Të dhëna të pavlefshme' }, { status: 400, headers: h });
  const o = await one<{ id: number; crypto_network: Network | null; payment_status: string; tx_hash: string | null }>(
    'SELECT id, crypto_network, payment_status, tx_hash FROM orders WHERE telegram_token = $1', [p.data.key]);
  if (!o || !o.crypto_network) return NextResponse.json({ error: 'Porosia nuk u gjet' }, { status: 404, headers: h });
  if (o.payment_status !== 'PENDING') return NextResponse.json({ ok: true, already: true }, { headers: h });
  const tx = p.data.tx.replace(/^.*\/(?:tx|transaction)\//i, '').trim();
  if (!NETWORK_INFO[o.crypto_network].txRe.test(tx)) {
    return NextResponse.json({ error: `Hash-i nuk duket si TXID i rrjetit ${NETWORK_INFO[o.crypto_network].chain}. Kopjoje nga portofoli ose nga ${o.crypto_network === 'TRC20' ? 'Tronscan' : o.crypto_network === 'ERC20' ? 'Etherscan' : 'BscScan'}.` }, { status: 400, headers: h });
  }
  await one('UPDATE orders SET tx_hash = $2, updated_at = now() WHERE id = $1 RETURNING id', [o.id, tx]);
  await logEvent(o.id, 'TX_SUBMITTED', `${o.crypto_network} TXID: ${tx}`, null);
  return NextResponse.json({ ok: true }, { headers: h });
}
