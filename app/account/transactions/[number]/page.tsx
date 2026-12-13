import { notFound, redirect } from 'next/navigation';
import { getCustomer } from '@/lib/customer-session';
import { refundState } from '@/lib/customer-refund';
import { requestRefund } from '../../actions';
import { RefundCountdown, RefundForm } from '../../refund-box';
import { customerOrder, INSTALL_UI, methodLabel, money, purchaseStatus, refundedAmount, STATUS_UI, when } from '@/lib/customer-data';

export default async function TxDetail(props: { params: Promise<{ number: string }>; searchParams: Promise<{ refund?: string }> }) {
  const { number } = await props.params;
  const sp = await props.searchParams;
  const me = await getCustomer();
  if (!me) redirect(`/account/login?next=${encodeURIComponent('/account/transactions/' + number)}`);
  const n = Number(number);
  // vetëm porositë e këtij klienti: një numër i huaj jep 404, njësoj si një numër që s'ekziston
  const o = Number.isInteger(n) && n > 0 ? await customerOrder(me.id, n) : null;
  if (!o) notFound();
  const st = purchaseStatus(o);
  const paid = o.payment_status === 'PAID' || o.payment_status === 'REFUNDED';
  const tl: { t: string; at: string | null; cls?: string }[] = [
    { t: 'Order placed', at: o.created_at, cls: 'on' },
    ...(o.payment_failed_at ? [{ t: 'Payment attempt failed', at: o.payment_failed_at, cls: 'bad' }] : []),
    paid ? { t: 'Payment confirmed', at: o.paid_at, cls: 'on' } : o.payment_status === 'CANCELLED' ? { t: o.auto_cancelled ? 'Cancelled automatically (no payment received)' : 'Cancelled', at: o.updated_at, cls: 'bad' } : { t: 'Awaiting payment', at: null },
    ...(paid ? [{ t: o.install_status === 'DONE' ? 'Robot installed' : INSTALL_UI[o.install_status], at: o.installed_at, cls: o.install_status === 'DONE' ? 'on' : undefined }] : []),
    ...(o.activation_notified_at ? [{ t: 'Activation notice sent — 72-hour refund window started', at: o.activation_notified_at, cls: 'on' }] : []),
    ...(o.payment_status === 'REFUNDED' ? [{ t: `Refunded ${money(refundedAmount(o), o.currency)}`, at: o.refund_decided_at || o.updated_at, cls: 'on' }] : []),
  ];
  return (
    <main className="acc-main">
      <a href="/account#transactions" className="small">← All transactions</a>
      <div className="acc-h" style={{ marginTop: 12 }}>
        <div><div className="small mono">ORDER #GG-{o.number}</div><h1>{o.robot}</h1></div>
        <span className={`b ${STATUS_UI[st].cls}`} style={{ fontSize: 13, padding: '6px 12px' }}>{STATUS_UI[st].label}</span>
      </div>
      <div className="acc-grid">
        <section className="card">
          <h2 style={{ fontSize: 18, marginBottom: 14 }}>Details</h2>
          <dl className="acc-kv">
            <dt>Product</dt><dd>{o.robot}</dd>
            <dt>Type</dt><dd>Purchase{o.payment_status === 'REFUNDED' ? ' (refunded)' : ''}</dd>
            <dt>Amount</dt><dd className="mono">{money(o.amount_cents, o.currency)}{o.crypto_amount ? ` · ${o.crypto_amount} USDT` : ''}</dd>
            {o.payment_status === 'REFUNDED' && <><dt>Refunded</dt><dd className="mono">{money(refundedAmount(o), o.currency)}</dd></>}
            <dt>Payment method</dt><dd>{methodLabel(o)}</dd>
            <dt>Status</dt><dd>{STATUS_UI[st].label}</dd>
            <dt>Placed</dt><dd>{when(o.created_at)}</dd>
            <dt>Paid</dt><dd>{when(o.paid_at)}</dd>
            {o.tx_hash && <><dt>Blockchain tx</dt><dd className="mono" style={{ fontSize: 12 }}><a href={`https://tronscan.org/#/transaction/${o.tx_hash}`} target="_blank" rel="noopener noreferrer">{o.tx_hash.slice(0, 10)}…{o.tx_hash.slice(-8)}</a></dd></>}
            {paid && <><dt>Installation</dt><dd>{INSTALL_UI[o.install_status]}</dd></>}
            {o.mt5_id && <><dt>MT5 account</dt><dd className="mono">{o.mt5_id}</dd></>}
          </dl>
        </section>
        <section className="card">
          <h2 style={{ fontSize: 18, marginBottom: 14 }}>Timeline</h2>
          <ol className="acc-tl">{tl.map((x, i) => <li key={i} className={x.cls}><div>{x.t}</div><div className="small mono">{x.at ? when(x.at) : '—'}</div></li>)}</ol>
          {st === 'PENDING' && <p className="small">Your access is issued automatically once the payment is confirmed. <a href="/pagesa">Go to checkout</a></p>}
          {st === 'FAILED' && <p className="small">The last payment attempt failed and no money was taken. You can place the order again from <a href="/pagesa">checkout</a>.</p>}
        </section>
      </div>
      <RefundSection orderId={o.id} number={o.number} customerId={me.id} flash={sp.refund} />
      <p className="small" style={{ marginTop: 24 }}>Questions about this order? Contact support and mention <b className="mono">#GG-{o.number}</b>. See the <a href="/terms-of-service">Terms of Service & Refund Policy</a>.</p>
    </main>
  );
}

const FLASH: Record<string, [string, 'ok' | 'alert']> = {
  sent: ['Your refund request was received. We sent you a confirmation by email and our team will process it.', 'ok'],
  closed: ['The 72-hour refund period has ended, so a change-of-mind refund is no longer possible. For defects, contact support.', 'alert'],
  exists: ['A refund request for this order already exists.', 'alert'], confirm: ['Please tick the confirmation box.', 'alert'],
  describe: ['Please describe the problem (at least 10 characters).', 'alert'], invalid: ['Invalid request.', 'alert'],
};
const STATUS_TXT: Record<string, string> = { REQUESTED: 'Received — being processed', MANUAL_REVIEW: 'Under review by our team', APPROVED: 'Approved — refund on its way', REJECTED: 'Not approved', INELIGIBLE: 'Not eligible (outside the refund period)', REFUNDED: 'Refunded' };

async function RefundSection({ orderId, number, customerId, flash }: { orderId: number; number: number; customerId: number; flash?: string }) {
  const st = await refundState(orderId, customerId);
  if (st.phase === 'NA') return flash && FLASH[flash] ? <div className={FLASH[flash][1]} id="refund">{FLASH[flash][0]}</div> : null;
  const f = flash && FLASH[flash];
  const dubai = (v: string) => new Date(v).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' (Dubai)';
  return (<section className="card acc-sec" id="refund" style={{ display: 'grid', gap: 12 }}>
    <div className="acc-h" style={{ marginBottom: 0 }}><h2 style={{ fontSize: 18 }}>Refund</h2>{st.phase === 'OPEN' && st.deadline && <RefundCountdown deadline={st.deadline} />}</div>
    {f && <div className={f[1]} style={{ margin: 0 }}>{f[0]}</div>}
    {st.phase === 'BEFORE_INSTALL' && <p className="small" style={{ margin: 0 }}>Your 72-hour refund period starts when we confirm in writing that your robot is installed and activated. You can already request a refund now (before installation the full amount is refunded).</p>}
    {st.phase === 'OPEN' && st.deadline && <p className="small" style={{ margin: 0 }}>You can request a change-of-mind refund until <b>{dubai(st.deadline)}</b>. After installation a 20% installation and service fee may be deducted (estimated refund: <b>€{((st.refundCents ?? 0) / 100).toFixed(2)}</b>).</p>}
    {st.phase === 'CLOSED' && st.deadline && <p className="small" style={{ margin: 0 }}>The refund period ended on {dubai(st.deadline)}.</p>}
    {(st.phase === 'BEFORE_INSTALL' || st.phase === 'OPEN' || st.phase === 'CLOSED') && <RefundForm number={number} deadline={st.phase === 'BEFORE_INSTALL' ? null : st.deadline} action={requestRefund} />}
    {st.phase === 'REQUESTED' && <div><span className={`b ${st.status === 'REJECTED' || st.status === 'INELIGIBLE' ? 'b-red' : st.status === 'REFUNDED' ? 'b-green' : 'b-gold'}`}>{STATUS_TXT[st.status || ''] || st.status}</span>
      {st.requestedAt && <p className="small" style={{ marginBottom: 0 }}>Requested on {dubai(st.requestedAt)}. The time of your request is what counts for the refund period.</p>}</div>}
    {st.phase === 'DONE' && <div><span className="b b-green">Refunded</span></div>}
  </section>);
}
