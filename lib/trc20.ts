// Kontroll automatik i pagesave USDT TRC20 në blockchain (TronGrid).
// Çdo porosi ka shumë unike (p.sh. 594.37 USDT), kështu transaksioni lidhet me një porosi të vetme.
import 'server-only';
import { one, q } from './db';
import { logEvent } from './orders';
import { getSettings, setSetting } from './settings';
import { onPaid } from './telegram';
import { fulfillOrder } from './accounts';
import { createCommissions } from './aff/engine';

const USDT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const API = process.env.TRONGRID_API_BASE || 'https://api.trongrid.io';

type Tx = { transaction_id: string; block_timestamp: number; to: string; type?: string; value: string; token_info?: { address?: string; decimals?: number } };

export async function checkTrc20(opts: { force?: boolean } = {}) {
  const pending = await q<{ id: number; crypto_amount: string; crypto_address: string; created_at: string; payment_status: string }>(
    `SELECT id, crypto_amount::text, crypto_address, created_at, payment_status FROM orders
     WHERE payment_method = 'CRYPTO' AND crypto_network = 'TRC20' AND tx_hash IS NULL AND crypto_address IS NOT NULL
       AND (payment_status = 'PENDING' OR (payment_status = 'CANCELLED' AND auto_cancelled))
       AND created_at > now() - interval '7 days'
     ORDER BY (payment_status = 'PENDING') DESC, created_at DESC`);
  if (!pending.length) return { checked: 0, matched: 0 };
  if (!opts.force) {
    const st = await getSettings();
    if (Date.now() - Number(st.trc20_checked_at || 0) < 20_000) return { checked: 0, matched: 0, throttled: true };
  }
  await setSetting('trc20_checked_at', String(Date.now()));

  let matched = 0;
  const byAddr = new Map<string, typeof pending>();
  for (const p of pending) byAddr.set(p.crypto_address, [...(byAddr.get(p.crypto_address) || []), p]);
  for (const [addr, orders] of byAddr) {
    const since = Math.min(...orders.map((o) => new Date(o.created_at).getTime())) - 10 * 60_000;
    const url = `${API}/v1/accounts/${addr}/transactions/trc20?only_to=true&only_confirmed=true&limit=200&contract_address=${USDT}&min_timestamp=${since}`;
    const headers: Record<string, string> = {};
    if (process.env.TRONGRID_API_KEY) headers['TRON-PRO-API-KEY'] = process.env.TRONGRID_API_KEY;
    let txs: Tx[] = [];
    try {
      const r = await fetch(url, { headers, cache: 'no-store' });
      const d = await r.json();
      txs = Array.isArray(d.data) ? d.data : [];
    } catch (e) {
      console.error('[trc20]', (e as Error).message);
      continue;
    }
    const open = orders.map((o) => ({ ...o, cents: Math.round(Number(o.crypto_amount) * 100), t: new Date(o.created_at).getTime() }));
    for (const tx of txs.sort((a, b) => a.block_timestamp - b.block_timestamp)) {
      if ((tx.type && tx.type !== 'Transfer') || tx.to !== addr || (tx.token_info?.address && tx.token_info.address !== USDT)) continue;
      const dec = tx.token_info?.decimals ?? 6;
      const got = Math.round(Number(tx.value) / 10 ** (dec - 2)); // në cent
      if (await one('SELECT 1 FROM orders WHERE tx_hash = $1', [tx.transaction_id])) continue;
      // e njëjta shumë (ose pak më shumë, me të njëjtat qindarka), pas krijimit të porosisë
      const i = open.findIndex((o) => tx.block_timestamp >= o.t - 2 * 60_000 && got >= o.cents && (got - o.cents) % 100 === 0 && got - o.cents <= 5000);
      if (i < 0) continue;
      const o = open.splice(i, 1)[0];
      const upd = await one<{ id: number }>(
        `UPDATE orders SET payment_status = 'PAID', paid_at = now(), tx_hash = $2, payment_ref = $2, paid_by = 'BLOCKCHAIN', auto_cancelled = FALSE, updated_at = now()
         WHERE id = $1 AND payment_status <> 'PAID' RETURNING id`, [o.id, tx.transaction_id]);
      if (!upd) continue;
      matched++;
      await logEvent(o.id, 'PAID', `Verifikuar automatikisht në blockchain (TRC20): ${(got / 100).toFixed(2)} USDT`, null);
      await fulfillOrder(o.id).catch((e) => console.error('[fulfill]', e.message));
      await createCommissions(o.id).catch((e) => console.error('[aff]', e.message));
      await onPaid(o.id, 'blockchain (automatikisht)').catch(() => {});
    }
  }
  return { checked: pending.length, matched };
}
