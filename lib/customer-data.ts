// Të dhënat që sheh klienti te llogaria. Çdo pyetje filtron me customer_id të sesionit: askush nuk sheh porositë e të tjerëve.
import 'server-only';
import { one, q } from './db';
import { refundCalc } from './terms';

export type OrderRow = {
  id: number; number: number; robot: string; slug: string; amount_cents: number; currency: string; payment_method: string; payment_status: string;
  paid_by: string | null; paid_at: string | null; created_at: string; updated_at: string; install_status: string; installed_at: string | null; mt5_id: string | null;
  crypto_network: string | null; crypto_amount: string | null; tx_hash: string | null; payment_failed_at: string | null; auto_cancelled: boolean | null;
  installation_activated_at: string | null; activation_notified_at: string | null; refund_status: string | null; refund_decided_at: string | null;
  refund_type: string | null; refund_requested_at: string | null; refund_taxes_cents: number | null; refund_work_cents: number | null; refund_manual_cents: number | null; acc_amount: number | null;
};

const SEL = `SELECT o.id, o.number, r.name AS robot, r.slug, o.amount_cents, o.currency, o.payment_method, o.payment_status, o.paid_by, o.paid_at, o.created_at, o.updated_at,
  o.install_status, o.installed_at, o.mt5_id, o.crypto_network, o.crypto_amount::text AS crypto_amount, o.tx_hash, o.payment_failed_at, o.auto_cancelled,
  a.installation_activated_at, a.activation_notified_at, a.refund_status, a.refund_decided_at, a.refund_type, a.refund_requested_at, a.refund_taxes_cents,
  a.refund_work_cents, a.refund_manual_cents, a.amount_cents AS acc_amount
  FROM orders o JOIN robots r ON r.id = o.robot_id
  LEFT JOIN LATERAL (SELECT * FROM terms_acceptances t WHERE t.order_id = o.id ORDER BY t.accepted_at DESC LIMIT 1) a ON true`;

export const customerOrders = (cid: number) => q<OrderRow>(`${SEL} WHERE o.customer_id = $1 ORDER BY o.created_at DESC`, [cid]);
export const customerOrder = (cid: number, number: number) => one<OrderRow>(`${SEL} WHERE o.customer_id = $1 AND o.number = $2`, [cid, number]);

export type TxStatus = 'SUCCESSFUL' | 'PENDING' | 'FAILED' | 'CANCELLED' | 'REFUNDED';
export type Tx = { key: string; number: number; type: 'PURCHASE' | 'REFUND'; product: string; amount_cents: number; currency: string; method: string; status: TxStatus; at: string };

export function methodLabel(o: Pick<OrderRow, 'payment_method' | 'crypto_network'>) {
  if (o.payment_method === 'WHOP' || o.payment_method === 'POK') return 'Card / Apple Pay (Whop)';
  if (o.payment_method === 'CRYPTO') return `USDT ${o.crypto_network || 'TRC20'}`;
  if (o.payment_method === 'FREE') return 'Free (FP Trading)';
  return 'Arranged with support';
}

export function purchaseStatus(o: OrderRow): TxStatus {
  if (o.payment_status === 'PAID') return 'SUCCESSFUL';
  if (o.payment_status === 'REFUNDED') return 'REFUNDED';
  if (o.payment_status === 'CANCELLED') return 'CANCELLED';
  return o.payment_failed_at ? 'FAILED' : 'PENDING';
}

/** Shuma e rimbursuar: nga llogaritja e kushteve (nëse ka pranim), përndryshe shuma e plotë. */
export function refundedAmount(o: OrderRow) {
  if (o.acc_amount == null) return o.amount_cents;
  const c = refundCalc({ amount_cents: o.acc_amount, installation_activated_at: o.installation_activated_at, activation_notified_at: o.activation_notified_at,
    refund_type: o.refund_type as never, refund_requested_at: o.refund_requested_at, refund_taxes_cents: o.refund_taxes_cents ?? 0, refund_work_cents: o.refund_work_cents, refund_manual_cents: o.refund_manual_cents });
  return c.refund ?? o.amount_cents;
}

export function transactions(orders: OrderRow[]): Tx[] {
  const out: Tx[] = [];
  for (const o of orders) {
    const method = methodLabel(o);
    out.push({ key: `p${o.id}`, number: o.number, type: 'PURCHASE', product: o.robot, amount_cents: o.amount_cents, currency: o.currency, method,
      status: purchaseStatus(o), at: o.paid_at || o.payment_failed_at || o.created_at });
    if (o.payment_status === 'REFUNDED')
      out.push({ key: `r${o.id}`, number: o.number, type: 'REFUND', product: o.robot, amount_cents: -refundedAmount(o), currency: o.currency, method, status: 'REFUNDED', at: o.refund_decided_at || o.updated_at });
  }
  return out.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}

export const STATUS_UI: Record<TxStatus, { label: string; cls: string }> = {
  SUCCESSFUL: { label: 'Successful', cls: 'b-green' }, PENDING: { label: 'Pending', cls: 'b-blue' }, FAILED: { label: 'Failed', cls: 'b-red' },
  CANCELLED: { label: 'Cancelled', cls: 'b-gray' }, REFUNDED: { label: 'Refunded', cls: 'b-gold' },
};
export const INSTALL_UI: Record<string, string> = { PENDING: 'Awaiting installation', IN_PROGRESS: 'Installation in progress', DONE: 'Installed' };

export function money(cents: number, cur = 'EUR') {
  const v = (Math.abs(cents) / 100).toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sym = cur === 'EUR' ? '€' : cur === 'USD' ? '$' : cur + ' ';
  return (cents < 0 ? '−' : '') + sym + v;
}
export function when(d: string | Date | null | undefined) {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-GB', { timeZone: process.env.APP_TZ || 'Europe/Tirane', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
