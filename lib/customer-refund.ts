// Kërkesa për rimbursim nga vetë klienti (te llogaria e tij). E njëjta llogaritje si te paneli (refundCalc);
// afati 72-orësh kontrollohet në server, jo vetëm te butoni.
import 'server-only';
import { one } from './db';
import { ACCEPTANCE_SELECT, REFUND_WINDOW_HOURS, refundCalc, type Acceptance } from './terms';

export type RefundPhase = 'NA' | 'BEFORE_INSTALL' | 'OPEN' | 'CLOSED' | 'REQUESTED' | 'DONE';
export type RefundState = { phase: RefundPhase; deadline: string | null; acc: Acceptance | null; requestedAt: string | null; status: string | null; refundCents: number | null; feeCents: number | null };

export async function refundState(orderId: number, customerId: number): Promise<RefundState> {
  const o = await one<{ id: number; payment_status: string; amount_cents: number; customer_id: number | null }>('SELECT id, payment_status, amount_cents, customer_id FROM orders WHERE id = $1', [orderId]);
  const none: RefundState = { phase: 'NA', deadline: null, acc: null, requestedAt: null, status: null, refundCents: null, feeCents: null };
  if (!o || o.customer_id !== customerId || o.amount_cents <= 0) return none;
  const acc = await one<Acceptance>(`${ACCEPTANCE_SELECT} WHERE a.order_id = $1 ORDER BY a.accepted_at DESC LIMIT 1`, [orderId]);
  if (o.payment_status === 'REFUNDED') return { ...none, phase: 'DONE', acc };
  if (o.payment_status !== 'PAID' || !acc) return { ...none, acc };
  const calc = refundCalc(acc);
  const deadline = acc.activation_notified_at ? new Date(new Date(acc.activation_notified_at).getTime() + REFUND_WINDOW_HOURS * 3600_000).toISOString() : null;
  const base = { deadline, acc, requestedAt: acc.refund_requested_at, status: acc.refund_status, refundCents: calc.refund, feeCents: calc.deduction };
  if (acc.refund_status && acc.refund_status !== 'NONE') return { ...base, phase: 'REQUESTED' };
  if (!deadline) return { ...base, phase: 'BEFORE_INSTALL' };
  return { ...base, phase: Date.now() < new Date(deadline).getTime() ? 'OPEN' : 'CLOSED' };
}
