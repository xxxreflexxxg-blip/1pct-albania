import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { one } from '@/lib/db';
import { amt, dtDubai } from '@/lib/format';
import { ACCEPTANCE_SELECT, refundCalc, type Acceptance } from '@/lib/terms';
import { REFUND_LABEL, REFUND_TYPE_LABEL } from '@/lib/terms-ui';
import PrintButton from '@/components/print-button';
import '../../print.css';

export const metadata = { title: 'Terms acceptance evidence' };

export default async function Evidence(props: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await props.params;
  const a = await one<Acceptance>(`${ACCEPTANCE_SELECT} WHERE a.id = $1`, [Number(id)]);
  if (!a) notFound();
  const snap = await one<{ content: string; created_at: string }>('SELECT content, created_at FROM terms_snapshots WHERE sha256 = $1', [a.terms_sha256]);
  const t = snap ? JSON.parse(snap.content) as { version: string; date: string; source_sha256: string; en_html?: string; sq_html: string; ar_html: string } : null;
  const c = refundCalc(a);
  const iso = (d: string | null) => (d ? new Date(d).toISOString() : '—');
  return (
    <div className="ev">
      <div className="wrap">
        <div className="bar"><div><h1>Terms of Service acceptance record</h1><div className="muted">Theonepercent · 1% Albania · Order GG-{a.number} · generated {dtDubai(new Date())}</div></div><PrintButton auto /></div>

        <h2>Customer and order</h2>
        <table><tbody>
          <tr><th>Customer name</th><td>{a.customer_name}</td></tr>
          <tr><th>Customer email</th><td>{a.customer_email}</td></tr>
          <tr><th>Purchased product</th><td>{a.product}</td></tr>
          <tr><th>Order ID</th><td className="mono">GG-{a.number} (internal id {a.order_id})</td></tr>
          <tr><th>Payment amount and currency</th><td>{amt(a.amount_cents, a.currency)} {a.currency}{a.crypto_amount ? ` (paid as ${Number(a.crypto_amount).toFixed(2)} USDT TRC20)` : ''} · method {a.payment_method}</td></tr>
          <tr><th>Payment status</th><td>{a.payment_status}{a.paid_by ? ` · confirmed by ${a.paid_by === 'WHOP' ? 'Whop verified webhook' : a.paid_by === 'BLOCKCHAIN' ? 'TRC20 blockchain verification' : 'manual'}` : ''}{a.paid_at ? ` · ${dtDubai(a.paid_at)} (${iso(a.paid_at)})` : ''}</td></tr>
          <tr><th>Payment reference</th><td className="mono">{a.payment_ref || '—'}</td></tr>
        </tbody></table>

        <h2>Acceptance</h2>
        <table><tbody>
          <tr><th>Acceptance confirmation</th><td>{a.accepted ? 'YES — the customer ticked the mandatory, initially unchecked checkbox before the payment session was created' : 'NO'}</td></tr>
          <tr><th>Acceptance date and time</th><td>{dtDubai(a.accepted_at, true)} · UTC {iso(a.accepted_at)}</td></tr>
          <tr><th>Terms of Service version</th><td>{a.terms_version}{t ? ` (${t.date})` : ''}</td></tr>
          <tr><th>Terms snapshot SHA-256</th><td className="mono">{a.terms_sha256}</td></tr>
          {t && <tr><th>Official source file SHA-256</th><td className="mono">{t.source_sha256}</td></tr>}
          <tr><th>IP address · page language</th><td className="mono">{a.client_ip || '—'} · {a.page_language || '—'}</td></tr>
          <tr><th>Browser</th><td className="mono">{a.user_agent || '—'}</td></tr>
        </tbody></table>
        <div className="box"><strong>Notice displayed before payment:</strong><br />{a.notice_text}</div>
        <div className="box"><strong>Checkbox accepted:</strong> ☑ {a.checkbox_text}</div>

        <h2>Installation, activation and refund window</h2>
        <table><tbody>
          <tr><th>Installation and activation</th><td>{a.installation_activated_at ? `${dtDubai(a.installation_activated_at, true)} · UTC ${iso(a.installation_activated_at)}` : 'Not yet confirmed'}</td></tr>
          <tr><th>Customer activation notification</th><td>{a.activation_notified_at ? `${dtDubai(a.activation_notified_at, true)} · UTC ${iso(a.activation_notified_at)} · ${a.activation_channel}` : 'Not yet sent'}</td></tr>
          <tr><th>72-hour change-of-mind deadline</th><td>{c.deadline ? `${dtDubai(c.deadline, true)} · UTC ${c.deadline.toISOString()}` : 'Starts with the activation notification'}</td></tr>
          <tr><th>Refund request</th><td>{a.refund_type ? `${REFUND_TYPE_LABEL[a.refund_type] || a.refund_type} · submitted ${dtDubai(a.refund_requested_at)} · status ${REFUND_LABEL[a.refund_status]?.[0] || a.refund_status}` : 'None'}</td></tr>
          <tr><th>Refund calculation</th><td>Paid {amt(c.paid, a.currency)} − deduction {amt(c.deduction, a.currency)} (20% fee = {amt(c.fee, a.currency)}) − non-refundable taxes {amt(c.taxes, a.currency)}{a.refund_tax_note ? ` (${a.refund_tax_note})` : ''} = <strong>{c.refund != null ? amt(c.refund, a.currency) : 'manual review'}</strong><div className="muted">{c.reason}</div></td></tr>
        </tbody></table>
        {a.activation_message && <div className="box" style={{ whiteSpace: 'pre-wrap' }}><strong>Written activation confirmation sent:</strong><br />{a.activation_message}</div>}

        <div className="pb" />
        <h2>Exact Terms of Service accepted (version {a.terms_version})</h2>
        {t ? <div className="terms">{t.en_html && <><section lang="en" dangerouslySetInnerHTML={{ __html: t.en_html }} /><div className="pb" /></>}<section lang="sq" dangerouslySetInnerHTML={{ __html: t.sq_html }} /><div className="pb" /><section lang="ar" dir="rtl" dangerouslySetInnerHTML={{ __html: t.ar_html }} /></div> : <p>Snapshot missing.</p>}
      </div>
    </div>
  );
}
