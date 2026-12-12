import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { CUST_LABEL, dt, money } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function Customers(props: { searchParams: Promise<{ q?: string; s?: string }> }) {
  await requireUser();
  const sp = await props.searchParams;
  const term = (sp.q || '').trim();
  const st = ['PENDING', 'ACTIVE', 'DISABLED'].includes(sp.s || '') ? sp.s! : '';
  const rows = await q<{ id: number; email: string; name: string; status: string; delivery_method: string; telegram_chat_id: string | null; created_at: string; last_login_at: string | null; email_verified_at: string | null; n: number; paid: number }>(
    `SELECT c.id, c.email, c.name, c.status, c.delivery_method, c.telegram_chat_id, c.created_at, c.last_login_at, c.email_verified_at,
       count(o.id)::int AS n, COALESCE(sum(o.amount_cents) FILTER (WHERE o.payment_status = 'PAID'), 0)::int AS paid
     FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
     WHERE ($1 = '' OR c.email ILIKE '%' || $1 || '%' OR c.name ILIKE '%' || $1 || '%') AND ($2 = '' OR c.status = $2)
     GROUP BY c.id ORDER BY c.created_at DESC LIMIT 300`, [term, st]);
  const waiting = await q<{ n: number }>(`SELECT count(*)::int AS n FROM orders WHERE account_status = 'NEEDS_LOGIN' AND customer_id IS NULL AND payment_status = 'PAID'`);
  return (<>
    <div className="top"><div><h1>Klientët</h1><p className="sub">Llogaritë krijohen automatikisht pas pagesës së konfirmuar.</p></div></div>
    {(waiting[0]?.n ?? 0) > 0 && <div className="alert">{waiting[0].n} blerje të paguara presin që pronari i llogarisë të hyjë (email-i kishte llogari). Mos i instaloni para lidhjes.</div>}
    <form className="row" style={{ gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
      <input name="q" defaultValue={term} placeholder="Kërko email ose emër" style={{ maxWidth: 320 }} />
      <select name="s" defaultValue={st} style={{ maxWidth: 200 }}><option value="">Të gjitha</option><option value="ACTIVE">Aktive</option><option value="PENDING">Pa aktivizuar</option><option value="DISABLED">Çaktivizuar</option></select>
      <button className="btn">Filtro</button>
    </form>
    <div className="tblwrap"><table className="tbl"><thead><tr><th>Klienti</th><th>Statusi</th><th>Dorëzimi</th><th>Porosi</th><th>Paguar</th><th>Krijuar</th><th>Hyrja e fundit</th></tr></thead>
      <tbody>{rows.length === 0 ? <tr><td colSpan={7} className="small">Ende s'ka llogari.</td></tr> : rows.map((r) => (
        <tr key={r.id}><td><Link href={`/admin/customers/${r.id}`}><b>{r.name}</b></Link><div className="small">{r.email}{r.email_verified_at ? ' ✓' : ''}</div></td>
          <td><span className={`b ${r.status === 'ACTIVE' ? 'b-green' : r.status === 'PENDING' ? 'b-gold' : 'b-gray'}`}>{CUST_LABEL[r.status]}</span></td>
          <td>{r.delivery_method === 'TELEGRAM' ? 'Telegram' : 'Email'}{r.telegram_chat_id ? ' · bot ✓' : ''}</td><td>{r.n}</td><td className="mono">{money(r.paid)}</td><td>{dt(r.created_at)}</td><td>{dt(r.last_login_at)}</td></tr>))}
      </tbody></table></div>
  </>);
}
