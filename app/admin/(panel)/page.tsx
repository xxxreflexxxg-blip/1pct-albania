import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { TZ, money, eur, dt } from '@/lib/format';
import { ORDER_SELECT, type OrderRow } from '@/lib/orders';
import { InstallBadge, PayBadge } from '@/components/ui';

export default async function Dashboard(props: { searchParams: Promise<{ err?: string }> }) {
  const searchParams = await props.searchParams;
  const s = await requireUser();
  const tz = [TZ];
  const today = await one<{ n: number; sum: number; free: number }>(
    `SELECT count(*) FILTER (WHERE payment_method <> 'FREE')::int AS n, COALESCE(sum(amount_cents),0)::int AS sum, count(*) FILTER (WHERE payment_method = 'FREE')::int AS free
     FROM orders WHERE payment_status = 'PAID' AND (paid_at AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date`, tz);
  const month = await one<{ n: number; sum: number; free: number }>(
    `SELECT count(*) FILTER (WHERE payment_method <> 'FREE')::int AS n, COALESCE(sum(amount_cents),0)::int AS sum, count(*) FILTER (WHERE payment_method = 'FREE')::int AS free
     FROM orders WHERE payment_status = 'PAID' AND date_trunc('month', paid_at AT TIME ZONE $1) = date_trunc('month', now() AT TIME ZONE $1)`, tz);
  const total = await one<{ sum: number; n: number }>(`SELECT COALESCE(sum(amount_cents),0)::int AS sum, count(*) FILTER (WHERE payment_method <> 'FREE')::int AS n FROM orders WHERE payment_status = 'PAID'`);
  const pend = await one<{ pay: number; inst: number }>(
    `SELECT count(*) FILTER (WHERE payment_status = 'PENDING')::int AS pay,
            count(*) FILTER (WHERE payment_status = 'PAID' AND install_status <> 'DONE')::int AS inst FROM orders`);
  const byRobot = await q<{ name: string; n: number; sum: number }>(
    `SELECT r.name, count(o.id)::int AS n, COALESCE(sum(o.amount_cents),0)::int AS sum
     FROM robots r LEFT JOIN orders o ON o.robot_id = r.id AND o.payment_status = 'PAID'
       AND date_trunc('month', o.paid_at AT TIME ZONE $1) = date_trunc('month', now() AT TIME ZONE $1)
     GROUP BY r.id, r.name, r.sort_order ORDER BY n DESC, r.sort_order`, tz);
  const top = byRobot.find((r) => r.n > 0 && r.sum > 0);
  const series = await q<{ d: string; sum: number; n: number }>(
    `SELECT to_char(g.day, 'DD.MM') AS d, COALESCE(sum(o.amount_cents),0)::int AS sum, count(o.id)::int AS n
     FROM generate_series((now() AT TIME ZONE $1)::date - 29, (now() AT TIME ZONE $1)::date, '1 day') AS g(day)
     LEFT JOIN orders o ON o.payment_status = 'PAID' AND (o.paid_at AT TIME ZONE $1)::date = g.day::date
     GROUP BY g.day ORDER BY g.day`, tz);
  const max = Math.max(1, ...series.map((x) => x.sum));
  const recent = await q<OrderRow>(`${ORDER_SELECT} ORDER BY o.created_at DESC LIMIT 8`);
  const samples = await one<{ n: number }>('SELECT count(*)::int AS n FROM orders WHERE is_sample');

  return (
    <>
      <div className="top">
        <div><h1>Përmbledhje</h1><p className="sub">Mirë se erdhe, {s.name}.</p></div>
        <Link href="/admin/orders/new" className="btn btn-red">+ Porosi me dorë</Link>
      </div>
      {searchParams.err === 'owner' && <div className="alert">Kjo faqe është vetëm për owner-in.</div>}
      {!!samples?.n && <div className="alert">Në panel ka {samples.n} porosi SHEMBULL për demonstrim. Fshiji te <Link href="/admin/orders">Porositë</Link> para se të nisësh shitjet.</div>}

      <div className="grid kpis">
        <div className="card kpi"><div className="k">Shitje sot</div><div className="v">{today?.n ?? 0}</div><div className="s">{eur(today?.sum ?? 0)} arkëtuar{today?.free ? ` · ${today.free} falas` : ''}</div></div>
        <div className="card kpi"><div className="k">Shitje këtë muaj</div><div className="v">{month?.n ?? 0}</div><div className="s">{month?.free ?? 0} robotë falas</div></div>
        <div className="card kpi"><div className="k">Arkëtuar këtë muaj</div><div className="v" style={{ color: 'var(--gold)' }}>{eur(month?.sum ?? 0)}</div><div className="s">Gjithsej: {eur(total?.sum ?? 0)} · {total?.n ?? 0} shitje</div></div>
        <div className="card kpi"><div className="k">Më i shituri (muaji)</div><div className="v" style={{ fontSize: 22, lineHeight: 1.4 }}>{top?.name ?? '—'}</div><div className="s">{top ? `${top.n} shitje · ${eur(top.sum)}` : 'Ende pa shitje këtë muaj'}</div></div>
      </div>

      <div className="grid kpis" style={{ marginTop: 14 }}>
        <Link href="/admin/orders?pay=PENDING" className="card kpi" style={{ color: 'inherit' }}><div className="k">Pagesa në pritje</div><div className="v" style={{ color: pend?.pay ? '#F2C766' : undefined }}>{pend?.pay ?? 0}</div><div className="s">Kontrollo POK / kripto dhe shëno "Paguar"</div></Link>
        <Link href="/admin/orders?install=open" className="card kpi" style={{ color: 'inherit' }}><div className="k">Instalime të hapura</div><div className="v" style={{ color: pend?.inst ? 'var(--blue)' : undefined }}>{pend?.inst ?? 0}</div><div className="s">Klientë të paguar që presin supportin</div></Link>
      </div>

      <div className="grid two" style={{ marginTop: 14 }}>
        <div className="card">
          <div className="sect" style={{ marginTop: 0 }}><h2>Arkëtimet, 30 ditët e fundit</h2><span className="small mono">EUR</span></div>
          <div className="bars" role="img" aria-label="Arkëtimet ditore në 30 ditët e fundit">
            {series.map((x) => <span key={x.d} className={x.sum ? '' : 'zero'} style={{ height: `${Math.max(1, (x.sum / max) * 100)}%` }} title={`${x.d}: ${eur(x.sum)} · ${x.n} porosi`} />)}
          </div>
          <div className="row small mono" style={{ justifyContent: 'space-between', marginTop: 8 }}><span>{series[0]?.d}</span><span>{series[series.length - 1]?.d}</span></div>
        </div>
        <div className="card">
          <div className="sect" style={{ marginTop: 0 }}><h2>Sipas robotit (muaji)</h2></div>
          <div style={{ display: 'grid', gap: 12 }}>
            {byRobot.map((r) => (
              <div key={r.name}>
                <div className="row" style={{ justifyContent: 'space-between' }}><span>{r.name}</span><span className="mono small">{r.n} · {eur(r.sum)}</span></div>
                <div style={{ height: 6, borderRadius: 99, background: '#141A22', marginTop: 6, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${(r.n / Math.max(1, ...byRobot.map((x) => x.n))) * 100}%`, background: 'linear-gradient(90deg,#D9262F,#E9B949)', borderRadius: 99 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="sect"><h2>Porositë e fundit</h2><Link href="/admin/orders">Të gjitha →</Link></div>
      <div className="tblwrap">
        <table className="tbl">
          <thead><tr><th>Nr.</th><th>Klienti</th><th>Roboti</th><th>Shuma</th><th>Pagesa</th><th>Instalimi</th><th>Data</th></tr></thead>
          <tbody>
            {recent.map((o) => (
              <tr key={o.id}>
                <td><Link href={`/admin/orders/${o.id}`} className="mono">#GG-{o.number}</Link>{o.is_sample && <div className="small">shembull</div>}</td>
                <td>{o.customer_name}<div className="small">{o.customer_telegram}</div></td>
                <td>{o.robot_name}</td>
                <td className="mono">{money(o.amount_cents, o.currency)}</td>
                <td><PayBadge s={o.payment_status} m={o.payment_method} by={o.paid_by} /></td>
                <td><InstallBadge s={o.install_status} /></td>
                <td className="small">{dt(o.created_at)}</td>
              </tr>
            ))}
            {!recent.length && <tr><td colSpan={7} className="small">Ende nuk ka porosi.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
