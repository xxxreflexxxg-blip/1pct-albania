import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { amt, dtDubai } from '@/lib/format';
import { ACCEPTANCE_SELECT, refundCalc, TERMS_VERSION, type Acceptance } from '@/lib/terms';
import { PayBadge } from '@/components/ui';
import Countdown from '@/components/countdown';
import { REFUND_LABEL } from '@/lib/terms-ui';

type SP = { q?: string; f?: string };


const FILTERS: [string, string, string][] = [
  ['', 'Të gjitha', ''],
  ['await', 'Paguar · pa aktivizim', `o.payment_status = 'PAID' AND a.installation_activated_at IS NULL`],
  ['notify', 'Aktivizuar · pa njoftim', `a.installation_activated_at IS NOT NULL AND a.activation_notified_at IS NULL`],
  ['open', 'Afati 72h i hapur', `a.activation_notified_at > now() - interval '72 hours'`],
  ['expired', 'Afati kaloi', `a.activation_notified_at <= now() - interval '72 hours'`],
  ['refunds', 'Rimbursime', `a.refund_status <> 'NONE'`],
  ['unpaid', 'Pa pagesë', `o.payment_status <> 'PAID'`],
];

export default async function TermsAcceptance(props: { searchParams: Promise<SP> }) {
  await requireUser();
  const sp = await props.searchParams;
  const where: string[] = []; const p: unknown[] = [];
  const f = FILTERS.find((x) => x[0] === (sp.f || '')) || FILTERS[0];
  if (f[2]) where.push(f[2]);
  if (sp.q) {
    p.push('%' + sp.q.trim().replace(/^#?gg-?/i, '') + '%');
    where.push(`(a.customer_name ILIKE $${p.length} OR a.customer_email ILIKE $${p.length} OR o.number::text ILIKE $${p.length})`);
  }
  const rows = await q<Acceptance>(`${ACCEPTANCE_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY a.accepted_at DESC LIMIT 300`, p);
  const noAcc = await q<{ id: number; number: number; customer_name: string; customer_email: string; source: string; payment_method: string; paid_at: string }>(
    `SELECT o.id, o.number, o.customer_name, o.customer_email, o.source, o.payment_method, o.paid_at FROM orders o
     WHERE o.payment_status = 'PAID' AND o.payment_method <> 'FREE' AND o.is_sample = FALSE
       AND NOT EXISTS (SELECT 1 FROM terms_acceptances a WHERE a.order_id = o.id) ORDER BY o.paid_at DESC NULLS LAST LIMIT 50`);
  const unmatched = await q<{ id: string; note: string | null; created_at: string }>(`SELECT id, note, created_at FROM webhook_events WHERE type = 'payment.unmatched' ORDER BY created_at DESC LIMIT 50`);
  const link = (patch: Partial<SP>) => {
    const u = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return '/admin/terms' + (u.toString() ? '?' + u : '');
  };
  const printHref = '/admin/print/terms?' + new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <>
      <div className="top">
        <div><h1>Terms Acceptance</h1><p className="sub">Pranimet e kushteve të shërbimit dhe rimbursimit (versioni aktual {TERMS_VERSION}). Afati 72-orësh llogaritet nga njoftimi i gatishmërisë, sipas orës së Dubait.</p></div>
        <a className="btn" href={printHref} target="_blank" rel="noopener">Eksporto PDF ({rows.length})</a>
      </div>

      <form className="row" style={{ marginBottom: 12 }}>
        {sp.f && <input type="hidden" name="f" value={sp.f} />}
        <input name="q" defaultValue={sp.q} placeholder="Kërko: email, emër ose nr. porosie (GG-1234)" aria-label="Kërko" style={{ maxWidth: 420 }} />
        <button className="btn">Kërko</button>
        {sp.q && <Link className="btn" href={link({ q: undefined })}>Pastro</Link>}
      </form>
      <div className="filters">{FILTERS.map(([k, label]) => <Link key={k || 'all'} className={'chip' + ((sp.f || '') === k ? ' on' : '')} href={link({ f: k || undefined })}>{label}</Link>)}</div>

      <div className="tblwrap">
        <table className="tbl">
          <thead><tr><th>Porosia</th><th>Klienti</th><th>Produkti · shuma</th><th>Pranuar</th><th>Pagesa</th><th>Aktivizimi / njoftimi</th><th>Afati 72h</th><th>Rimbursim i vlerësuar</th><th></th></tr></thead>
          <tbody>
            {rows.map((a) => {
              const c = refundCalc(a);
              const [rl, rc] = REFUND_LABEL[a.refund_status] || [a.refund_status, 'b-gray'];
              return (
                <tr key={a.id}>
                  <td><Link href={`/admin/terms/${a.id}`} className="mono">#GG-{a.number}</Link><div className="small mono">v{a.terms_version}</div></td>
                  <td><div>{a.customer_name}</div><div className="small">{a.customer_email}</div></td>
                  <td>{a.product}<div className="small mono">{amt(a.amount_cents, a.currency)}{a.crypto_amount ? ` · ${Number(a.crypto_amount).toFixed(2)} USDT` : ''}</div></td>
                  <td className="small">{dtDubai(a.accepted_at)}</td>
                  <td><PayBadge s={a.payment_status} m={a.payment_method} by={a.paid_by} /></td>
                  <td className="small">
                    {a.installation_activated_at ? <>Aktivizuar: {dtDubai(a.installation_activated_at)}</> : <span className="b b-gray">Pa aktivizuar</span>}
                    {a.activation_notified_at ? <div>Njoftuar: {dtDubai(a.activation_notified_at)}</div> : a.installation_activated_at ? <div><span className="b b-gold">Pa njoftim</span></div> : null}
                  </td>
                  <td>{c.deadline ? (c.msLeft! > 0 ? <Countdown deadline={c.deadline.toISOString()} compact /> : <span className="b b-red">Kaloi · pa të drejtë</span>) : <span className="small">Nuk ka nisur</span>}</td>
                  <td className="small">
                    {a.payment_status === 'PAID' || a.payment_status === 'REFUNDED' ? <><strong className="mono" style={{ color: '#F4F3F0' }}>{c.refund != null ? amt(c.refund, a.currency) : 'Manual'}</strong><div>{c.eligible === false ? 'Ndryshim mendjeje: refuzohet' : c.stage === 'BEFORE_WORK' ? 'I plotë (para punës)' : '−20% tarifë'}</div></> : '—'}
                    {a.refund_status !== 'NONE' && <div style={{ marginTop: 4 }}><span className={'b ' + rc}>{rl}</span></div>}
                  </td>
                  <td><Link className="btn btn-sm" href={`/admin/terms/${a.id}`}>Hap</Link></td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={9} className="small">Asnjë pranim me këto filtra.</td></tr>}
          </tbody>
        </table>
      </div>

      {(noAcc.length > 0 || unmatched.length > 0) && (
        <div className="grid two" style={{ marginTop: 18 }}>
          <div className="card">
            <h2 style={{ fontSize: 16, marginBottom: 6 }}>Porosi të paguara pa pranim kushtesh ({noAcc.length})</h2>
            <p className="small" style={{ margin: '0 0 10px' }}>Zakonisht porosi të shtuara me dorë nga paneli. Për to nuk ka provë pranimi.</p>
            {noAcc.length ? noAcc.map((o) => <div key={o.id} className="row small" style={{ justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid #121821' }}><Link href={`/admin/orders/${o.id}`} className="mono">#GG-{o.number}</Link><span>{o.customer_email}</span><span>{o.source === 'MANUAL' ? 'manuale' : o.payment_method}</span></div>) : <p className="small">Asnjë.</p>}
          </div>
          <div className="card">
            <h2 style={{ fontSize: 16, marginBottom: 6 }}>Pagesa Whop pa porosi ({unmatched.length})</h2>
            <p className="small" style={{ margin: '0 0 10px' }}>Pagesa që nuk erdhën nga checkout-i i faqes (p.sh. blerje direkte te Whop). Fshihi produktet publike te Whop që të mos anashkalohen kushtet.</p>
            {unmatched.length ? unmatched.map((u) => { let n: { payment?: string; total?: unknown; currency?: string } = {}; try { n = JSON.parse(u.note || '{}'); } catch {} return <div key={u.id} className="row small mono" style={{ justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid #121821' }}><span>{n.payment || u.id}</span><span>{n.total != null ? `${n.total} ${n.currency || ''}` : ''}</span><span>{dtDubai(u.created_at)}</span></div>; }) : <p className="small">Asnjë.</p>}
          </div>
        </div>
      )}
    </>
  );
}
