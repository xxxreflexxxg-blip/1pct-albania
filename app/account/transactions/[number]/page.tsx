import { notFound, redirect } from 'next/navigation';
import { getCustomer } from '@/lib/customer-session';
import { customerOrder, INSTALL_UI, methodLabel, money, purchaseStatus, refundedAmount, STATUS_UI, when } from '@/lib/customer-data';

export default async function TxDetail(props: { params: Promise<{ number: string }> }) {
  const { number } = await props.params;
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
      <p className="small" style={{ marginTop: 24 }}>Questions about this order? Contact support and mention <b className="mono">#GG-{o.number}</b>. See the <a href="/terms-of-service">Terms of Service & Refund Policy</a>.</p>
    </main>
  );
}
