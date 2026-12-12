import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { amt, dtDubai } from '@/lib/format';
import { ACCEPTANCE_SELECT, refundCalc, type Acceptance } from '@/lib/terms';
import { REFUND_LABEL } from '@/lib/terms-ui';
import PrintButton from '@/components/print-button';
import '../print.css';

export const metadata = { title: 'Terms acceptance records' };
const F: Record<string, string> = {
  await: `o.payment_status = 'PAID' AND a.installation_activated_at IS NULL`, notify: `a.installation_activated_at IS NOT NULL AND a.activation_notified_at IS NULL`,
  open: `a.activation_notified_at > now() - interval '72 hours'`, expired: `a.activation_notified_at <= now() - interval '72 hours'`,
  refunds: `a.refund_status <> 'NONE'`, unpaid: `o.payment_status <> 'PAID'`,
};

export default async function Records(props: { searchParams: Promise<{ q?: string; f?: string }> }) {
  await requireUser();
  const sp = await props.searchParams;
  const where: string[] = []; const p: unknown[] = [];
  if (sp.f && F[sp.f]) where.push(F[sp.f]);
  if (sp.q) { p.push('%' + sp.q.trim().replace(/^#?gg-?/i, '') + '%'); where.push(`(a.customer_name ILIKE $1 OR a.customer_email ILIKE $1 OR o.number::text ILIKE $1)`); }
  const rows = await q<Acceptance>(`${ACCEPTANCE_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY a.accepted_at DESC LIMIT 1000`, p);
  return (
    <div className="ev">
      <div className="wrap" style={{ maxWidth: 1100 }}>
        <div className="bar"><div><h1>Terms of Service acceptance records</h1><div className="muted">Theonepercent · {rows.length} records{sp.q ? ` · search “${sp.q}”` : ''}{sp.f ? ` · filter ${sp.f}` : ''} · generated {dtDubai(new Date())}</div></div><PrintButton auto /></div>
        <table className="list"><thead><tr><th style={{ width: 'auto' }}>Order</th><th style={{ width: 'auto' }}>Customer</th><th style={{ width: 'auto' }}>Product · amount</th><th style={{ width: 'auto' }}>Accepted (Dubai)</th><th style={{ width: 'auto' }}>Version · snapshot</th><th style={{ width: 'auto' }}>Payment</th><th style={{ width: 'auto' }}>Activation notice</th><th style={{ width: 'auto' }}>Deadline · refund</th></tr></thead>
          <tbody>{rows.map((a) => { const c = refundCalc(a); return (
            <tr key={a.id}>
              <td className="mono">GG-{a.number}</td>
              <td>{a.customer_name}<br /><span className="muted">{a.customer_email}</span></td>
              <td>{a.product}<br />{amt(a.amount_cents, a.currency)}</td>
              <td>{dtDubai(a.accepted_at, true)}</td>
              <td>v{a.terms_version}<br /><span className="mono">{a.terms_sha256.slice(0, 16)}…</span></td>
              <td>{a.payment_status}{a.paid_by ? ` · ${a.paid_by}` : ''}<br /><span className="mono">{a.payment_ref ? a.payment_ref.slice(0, 22) : ''}</span></td>
              <td>{a.activation_notified_at ? dtDubai(a.activation_notified_at) : '—'}</td>
              <td>{c.deadline ? dtDubai(c.deadline) : '—'}<br />{a.refund_status !== 'NONE' ? REFUND_LABEL[a.refund_status]?.[0] : c.eligible === false ? 'change of mind: expired' : ''}</td>
            </tr>); })}</tbody></table>
      </div>
    </div>
  );
}
