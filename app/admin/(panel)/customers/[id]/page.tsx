import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { CUST_LABEL, dt, money } from '@/lib/format';
import { PayBadge } from '@/components/ui';
import { emailEnabled } from '@/lib/terms-notify';
import { tgEnabled } from '@/lib/telegram';
import { claimNow, correctEmail, manualActivationLink, resendActivation, setDisabled } from '../actions';

const ERR: Record<string, string> = { nochannel: 'Linku nuk u dërgua: kanali i zgjedhur nuk është gati (email-i pa RESEND_API_KEY, ose klienti s’e ka hapur botin).', notpending: 'Llogaria është tashmë aktive.',
  email: 'Email i pavlefshëm.', reason: 'Shkruaj arsyen e korrigjimit (të paktën 5 shkronja).', confirm: 'Konfirmo që e ke verifikuar identitetin e klientit.', taken: 'Ky email i përket një llogarie tjetër.' };

export default async function CustomerPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string; ch?: string; n?: string }> }) {
  const me = await requireUser();
  const { id } = await props.params; const sp = await props.searchParams;
  const c = await one<{ id: number; email: string; name: string; status: string; delivery_method: string; telegram_chat_id: string | null; telegram_username: string | null; lang: string;
    email_verified_at: string | null; created_at: string; activated_at: string | null; last_login_at: string | null }>('SELECT * FROM customers WHERE id = $1', [Number(id)]);
  if (!c) notFound();
  const orders = await q<{ id: number; number: number; robot: string; amount_cents: number; currency: string; payment_status: string; payment_method: string; paid_by: string | null; created_at: string }>(
    'SELECT o.id, o.number, r.name AS robot, o.amount_cents, o.currency, o.payment_status, o.payment_method, o.paid_by, o.created_at FROM orders o JOIN robots r ON r.id = o.robot_id WHERE o.customer_id = $1 ORDER BY o.created_at DESC', [c.id]);
  const waiting = await q<{ id: number; number: number }>(`SELECT id, number FROM orders WHERE customer_id IS NULL AND lower(customer_email) = lower($1) AND payment_status IN ('PAID','REFUNDED')`, [c.email]);
  const changes = await q<{ old_email: string; new_email: string; reason: string; created_at: string; name: string | null }>('SELECT e.*, u.name FROM customer_email_changes e LEFT JOIN users u ON u.id = e.changed_by WHERE customer_id = $1 ORDER BY e.created_at DESC', [c.id]);
  const owner = me.role === 'OWNER';
  const flash = (await cookies()).get('gg_actlink')?.value || '';
  const link = owner && sp.ok === 'link' && flash.startsWith(c.id + '|') && c.status === 'PENDING' ? flash.slice(flash.indexOf('|') + 1) : null;
  const H = (n: string, v: string | number) => <input type="hidden" name={n} value={v} />;
  return (<>
    <div className="top"><div><Link href="/admin/customers" className="small">← Klientët</Link><h1 style={{ marginTop: 6 }}>{c.name}</h1>
      <div className="row" style={{ marginTop: 8 }}><span className={`b ${c.status === 'ACTIVE' ? 'b-green' : c.status === 'PENDING' ? 'b-gold' : 'b-gray'}`}>{CUST_LABEL[c.status]}</span>{c.email_verified_at && <span className="b b-blue">EMAIL I VËRTETUAR</span>}</div></div></div>
    {sp.ok === 'sent' && <div className="ok">Linku i aktivizimit u dërgua me {sp.ch === 'TELEGRAM' ? 'Telegram' : 'email'}.</div>}
    {sp.ok === 'email' && <div className="ok">Email-i u korrigjua. Klienti duhet ta vërtetojë sërish dhe u nxor nga të gjitha pajisjet.</div>}
    {sp.ok === 'disabled' && <div className="ok">Llogaria u çaktivizua.</div>}{sp.ok === 'enabled' && <div className="ok">Llogaria u riaktivizua.</div>}
    {sp.ok === 'claimed' && <div className="ok">{sp.n} blerje u lidhën.</div>}
    {sp.err && ERR[sp.err] && <div className="alert">{ERR[sp.err]}</div>}
    {link && <div className="ok" style={{ wordBreak: 'break-all' }}>Linku (vlen {48} orë, përdoret një herë — jepja vetëm klientit, pasi ta keni verifikuar):<br /><span className="mono" style={{ userSelect: 'all' }}>{link}</span></div>}
    <div className="grid2" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 16 }}>
      <div className="card"><h2 style={{ fontSize: 17, marginBottom: 14 }}>Llogaria</h2>
        <dl className="kv">
          <dt>Email</dt><dd>{c.email}</dd><dt>Gjuha</dt><dd>{c.lang === 'sq' ? 'Shqip' : 'Anglisht'}</dd>
          <dt>Dorëzimi</dt><dd>{c.delivery_method === 'TELEGRAM' ? 'Telegram' : 'Email'}</dd>
          <dt>Telegram</dt><dd>{c.telegram_chat_id ? `I lidhur ${c.telegram_username || ''}` : 'Jo'}</dd>
          <dt>Krijuar</dt><dd>{dt(c.created_at)}</dd><dt>Aktivizuar</dt><dd>{dt(c.activated_at)}</dd><dt>Hyrja e fundit</dt><dd>{dt(c.last_login_at)}</dd>
        </dl>
        {c.status === 'PENDING' && <div className="row" style={{ gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
          {emailEnabled() && <form action={resendActivation}>{H('id', c.id)}{H('channel', 'EMAIL')}<button className="btn btn-red btn-sm">Dërgo linkun me email</button></form>}
          {tgEnabled() && c.telegram_chat_id && <form action={resendActivation}>{H('id', c.id)}{H('channel', 'TELEGRAM')}<button className="btn btn-sm">Dërgo me Telegram</button></form>}
          {owner && <form action={manualActivationLink}>{H('id', c.id)}<button className="btn btn-sm">Gjenero link manual</button></form>}
        </div>}
        {owner && <form action={setDisabled} style={{ marginTop: 12 }}>{H('id', c.id)}{H('disable', c.status === 'DISABLED' ? '0' : '1')}<button className="btn btn-sm">{c.status === 'DISABLED' ? 'Riaktivizo llogarinë' : 'Çaktivizo llogarinë'}</button></form>}
      </div>
      {owner && <div className="card"><h2 style={{ fontSize: 17, marginBottom: 6 }}>Korrigjim email-i</h2>
        <p className="small" style={{ marginTop: 0 }}>Klienti nuk mund ta ndryshojë email-in. Korrigjoje vetëm pasi ta kesh verifikuar identitetin; ndryshimi regjistrohet.</p>
        <form action={correctEmail} style={{ display: 'grid', gap: 10 }}>{H('id', c.id)}
          <div><label htmlFor="ne">Email-i i saktë</label><input id="ne" name="email" type="email" required /></div>
          <div><label htmlFor="rs">Arsyeja</label><input id="rs" name="reason" required minLength={5} /></div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 500 }}><input type="checkbox" name="confirm" style={{ width: 18, minHeight: 18 }} /> E kam verifikuar identitetin e klientit</label>
          <button className="btn btn-sm" style={{ justifySelf: 'start' }}>Korrigjo email-in</button></form>
        {changes.length > 0 && <ul className="small" style={{ marginTop: 12 }}>{changes.map((x, i) => <li key={i}>{dt(x.created_at)}: {x.old_email} → {x.new_email} ({x.name || '—'}): {x.reason}</li>)}</ul>}
      </div>}
    </div>
    {waiting.length > 0 && <div className="alert" style={{ marginTop: 16 }}>Blerje me këtë email që s'janë lidhur ende: {waiting.map((w) => `#GG-${w.number}`).join(', ')}. Lidhen automatikisht kur klienti hyn me email të vërtetuar.
      {c.email_verified_at && <form action={claimNow} style={{ marginTop: 8 }}>{H('id', c.id)}<button className="btn btn-sm">Lidhi tani</button></form>}</div>}
    <div className="sect" style={{ marginTop: 20 }}><h2>Porositë e llogarisë</h2></div>
    <div className="tblwrap"><table className="tbl"><thead><tr><th>Porosia</th><th>Roboti</th><th>Shuma</th><th>Pagesa</th><th>Data</th></tr></thead>
      <tbody>{orders.length === 0 ? <tr><td colSpan={5} className="small">S'ka porosi.</td></tr> : orders.map((o) => (
        <tr key={o.id}><td><Link href={`/admin/orders/${o.id}`}>#GG-{o.number}</Link></td><td>{o.robot}</td><td className="mono">{money(o.amount_cents, o.currency)}</td><td><PayBadge s={o.payment_status} m={o.payment_method} by={o.paid_by} /></td><td>{dt(o.created_at)}</td></tr>))}
      </tbody></table></div>
  </>);
}
