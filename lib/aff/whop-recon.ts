// Rakordimi ditor me Whop: krahason pagesat e Whop (48 orët e fundit) me porositë tona për të gjetur pagesa që mungojnë.
// Përdor GET /api/v1/payments (account_id, created_after, first/after) me WHOP_API_KEY. Vetëm lexim: nuk ndryshon asgjë në Whop.
import 'server-only';
import { q } from '../db';
import { getSettings } from '../settings';

const API = (process.env.WHOP_API_BASE || 'https://api.whop.com/api/v1').replace(/\/$/, '');
export async function whopReconcile() {
  const key = process.env.WHOP_API_KEY;
  const st = await getSettings();
  const account = st.whop_company_id || '';
  const findings: { kind: string; detail: unknown }[] = [];
  if (!key || !account) return { ok: true, skipped: true, findings };
  const since = new Date(Date.now() - 48 * 3600_000).toISOString();
  const seen = new Set<string>();
  let after = '';
  for (let i = 0; i < 10; i++) {
    const u = `${API}/payments?account_id=${encodeURIComponent(account)}&created_after=${encodeURIComponent(since)}&first=100${after ? `&after=${encodeURIComponent(after)}` : ''}`;
    const r = await fetch(u, { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store' });
    if (!r.ok) { findings.push({ kind: 'WHOP_API_ERROR', detail: r.status }); break; }
    const j = (await r.json()) as { data?: Record<string, any>[]; page_info?: { has_next_page?: boolean; end_cursor?: string } };
    for (const p of j.data || []) {
      if (p.id) seen.add(p.id);
      const key2 = p.metadata?.order_key;
      const paid = String(p.status || p.substatus || '').toLowerCase() === 'paid' || !!p.paid_at;
      if (key2 && paid) {
        const o = (await q<{ number: number; payment_status: string }>('SELECT number, payment_status FROM orders WHERE telegram_token = $1', [String(key2)]))[0];
        if (!o) findings.push({ kind: 'WHOP_PAYMENT_WITHOUT_ORDER', detail: { payment: p.id } });
        else if (o.payment_status !== 'PAID' && o.payment_status !== 'REFUNDED') findings.push({ kind: 'WHOP_PAID_ORDER_NOT_MARKED', detail: { payment: p.id, order: o.number } });
      }
    }
    if (!j.page_info?.has_next_page || !j.page_info.end_cursor) break;
    after = j.page_info.end_cursor;
  }
  if (!findings.some((f) => f.kind === 'WHOP_API_ERROR')) {
    const local = await q<{ number: number; payment_ref: string }>(`SELECT number, payment_ref FROM orders WHERE paid_by = 'WHOP' AND paid_at > $1::timestamptz AND payment_ref LIKE 'pay\\_%'`, [since]);
    for (const o of local) if (!seen.has(o.payment_ref)) findings.push({ kind: 'ORDER_PAYMENT_NOT_FOUND_IN_WHOP', detail: o });
  }
  await q('INSERT INTO aff_recon_runs (kind, ok, findings) VALUES ($1,$2,$3::jsonb)', ['WHOP', findings.length === 0, JSON.stringify(findings)]);
  return { ok: findings.length === 0, findings };
}
