import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { dt, money } from '@/lib/format';
import { ORDER_SELECT, type OrderRow } from '@/lib/orders';
import { CUST_LABEL } from '@/lib/format';
import { InstallBadge, MethodBadge, PayBadge, Tg } from '@/components/ui';
import { NETWORK_INFO, type Network } from '@/lib/settings';
import { botUsername } from '@/lib/telegram';
import { addNote, assignOrder, deleteOrders, setInstall, setPayment, updateCustomer } from '../../actions';

const EV: Record<string, string> = {
  CREATED: 'Porosia u krijua', PAID: 'Pagesa u konfirmua', PAYMENT_PENDING: 'Pagesa u kthye në pritje', PAYMENT_CANCELLED: 'Porosia u anulua',
  PAYMENT_REFUNDED: 'Pagesa u rimbursua', INSTALL_STARTED: 'Instalimi nisi', INSTALLED: 'Roboti u instalua', INSTALL_RESET: 'Instalimi u kthye në pritje',
  ASSIGNED: 'Caktim supporti', TX_SUBMITTED: 'Klienti dërgoi TXID-në', PROOF_UPLOADED: 'Klienti dërgoi foton e pagesës', AUTO_CANCELLED: 'Anulim automatik', NOTE: 'Shënim', EDITED: 'Ndryshim', TELEGRAM_LINKED: 'Klienti hapi botin në Telegram',
};

export default async function OrderPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; ok?: string }> }) {
  const params = await props.params;
  const searchParams = await props.searchParams;
  const me = await requireUser();
  const o = await one<OrderRow & { account_status?: string | null; delivery_method?: string | null }>(`${ORDER_SELECT} WHERE o.id = $1`, [Number(params.id)]);
  if (!o) notFound();
  const events = await q<{ id: number; type: string; message: string | null; created_at: string; name: string | null }>(
    'SELECT e.*, u.name FROM order_events e LEFT JOIN users u ON u.id = e.user_id WHERE e.order_id = $1 ORDER BY e.created_at DESC', [o.id]);
  const team = await q<{ id: number; name: string }>('SELECT id, name FROM users WHERE active ORDER BY name');
  const proofs = await q<{ id: number; created_at: string; size_bytes: number }>('SELECT id, created_at, size_bytes FROM payment_proofs WHERE order_id = $1 ORDER BY created_at DESC', [o.id]);
  const botUser = await botUsername();
  const topicUrl = o.telegram_topic_chat && o.telegram_topic_id ? `https://t.me/c/${o.telegram_topic_chat.replace(/^-100/, '')}/${o.telegram_topic_id}` : null;
  const H = (n: string, v: string | number) => <input type="hidden" name={n} value={v} />;
  const extra = await one<{ account_status: string | null; delivery_method: string | null; customer_id: number | null }>('SELECT account_status, delivery_method, customer_id FROM orders WHERE id = $1', [o.id]);
  Object.assign(o, extra);
  const acct = extra?.customer_id ? await one<{ id: number; email: string; status: string }>('SELECT id, email, status FROM customers WHERE id = $1', [extra.customer_id]) : null;

  return (
    <>
      <div className="top">
        <div>
          <Link href="/admin/orders" className="small">← Porositë</Link>
          <h1 style={{ marginTop: 6 }}>#GG-{o.number} · {o.robot_name}</h1>
          <div className="row" style={{ marginTop: 8 }}><PayBadge s={o.payment_status} m={o.payment_method} by={o.paid_by} /><InstallBadge s={o.install_status} /><MethodBadge m={o.payment_method} n={o.crypto_network} />{o.is_sample && <span className="b b-gray">SHEMBULL</span>}</div>
        </div>
        <div className="row">
          {o.payment_status !== 'PAID' && (me.role === 'OWNER' || !['WHOP', 'CRYPTO'].includes(o.payment_method)) && <form action={setPayment}>{H('id', o.id)}{H('status', 'PAID')}<button className="btn btn-red">{o.payment_method === 'FREE' ? 'Verifiko llogarinë FP' : 'Shëno paguar'}</button></form>}
          {o.payment_status === 'PAID' && o.install_status === 'PENDING' && <form action={setInstall}>{H('id', o.id)}{H('status', 'IN_PROGRESS')}<button className="btn btn-red">Nis instalimin</button></form>}
          {o.payment_status === 'PAID' && o.install_status === 'IN_PROGRESS' && <form action={setInstall}>{H('id', o.id)}{H('status', 'DONE')}<button className="btn btn-red">Shëno instaluar</button></form>}
        </div>
      </div>

      {o.payment_status === 'PAID' && (o.paid_by === 'WHOP' || o.paid_by === 'BLOCKCHAIN') && (
        <div className="ok" style={{ fontSize: 16, fontWeight: 700, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 22 }}>✅</span>
          <span>PAGUAR · konfirmuar automatikisht {o.paid_by === 'WHOP' ? 'nga Whop' : 'në blockchain (USDT TRC20)'}{o.paid_at ? ` · ${dt(o.paid_at)}` : ''}</span>
          <span className="small" style={{ fontWeight: 500 }}>Paratë kanë ardhur, nuk ka nevojë për kontroll. Vazhdo me instalimin.</span>
        </div>
      )}
      {o.payment_status === 'PENDING' && ['WHOP', 'CRYPTO'].includes(o.payment_method) && (
        <div className="alert" style={{ background: '#241C0B', borderColor: '#5A4718', color: '#F2C766' }}>⏳ Ende pa pagesë. Kur klienti paguan, porosia bëhet "PAGUAR" vetë (Whop / blockchain). Mos e instaloni pa u bërë PAGUAR.</div>
      )}
      {searchParams?.ok === 'kept' && <div className="alert">Kjo porosi është e paguar dhe ka pranimin e kushteve: ruhet si provë për mosmarrëveshje pagesash dhe nuk fshihet.</div>}
      {searchParams?.err === 'auto' && <div className="alert">Pagesat me Whop dhe USDT konfirmohen vetëm automatikisht. Me dorë mund t'i ndryshojë vetëm owner-i.</div>}

      <div className="grid two">
        <div className="grid" style={{ alignContent: 'start' }}>
          <div className="card">
            <h2 style={{ fontSize: 17, marginBottom: 14 }}>Porosia</h2>
            <dl className="kv">
              <dt>Roboti</dt><dd>{o.robot_name}</dd>
              <dt>Shuma</dt><dd className="mono">{money(o.amount_cents, o.currency)}</dd>
              <dt>Pagesa</dt><dd>{o.payment_method === 'FREE' ? 'Falas, me llogari FP Trading' : o.payment_method}{o.payment_ref ? ` · ref ${o.payment_ref}` : ''}</dd>
              {o.crypto_network && (<>
                <dt>USDT</dt><dd><strong className="mono">{Number(o.crypto_amount)} USDT</strong> · {NETWORK_INFO[o.crypto_network as Network]?.label}</dd>
                <dt>Adresa jonë</dt><dd className="mono small"><a href={NETWORK_INFO[o.crypto_network as Network]?.addr(o.crypto_address || '')} target="_blank" rel="noopener">{o.crypto_address}</a></dd>
                {o.tx_hash && <><dt>TXID</dt><dd className="mono small"><a href={NETWORK_INFO[o.crypto_network as Network]?.tx(o.tx_hash)} target="_blank" rel="noopener">{o.tx_hash} ↗</a></dd></>}
              </>)}
              <dt>Paguar më</dt><dd>{dt(o.paid_at)}</dd>
              <dt>Instaluar më</dt><dd>{dt(o.installed_at)}</dd>
              <dt>Krijuar</dt><dd>{dt(o.created_at)} · {o.source === 'MANUAL' ? 'me dorë' : 'nga faqja'}</dd>
              <dt>Telegram bot</dt><dd>{o.telegram_chat_id ? <span className="b b-blue">E lidhur</span> : <span className="small">Klienti ende s'e ka hapur botin</span>}
                {topicUrl && <div style={{ marginTop: 6 }}><a href={topicUrl} target="_blank" rel="noopener">Hap temën në grupin e supportit ↗</a></div>}
                {botUser && !o.telegram_chat_id && <div className="small" style={{ marginTop: 6 }}>Linku për klientin: <span className="mono" style={{ userSelect: 'all' }}>https://t.me/{botUser}?start={o.telegram_token}</span></div>}</dd>
              <dt>Llogaria</dt><dd>{acct ? <><Link href={`/admin/customers/${acct.id}`}>{acct.email}</Link> <span className={`b ${acct.status === 'ACTIVE' ? 'b-green' : acct.status === 'PENDING' ? 'b-gold' : 'b-gray'}`}>{CUST_LABEL[acct.status]}</span></>
                : o.account_status === 'NEEDS_LOGIN' ? <span className="b b-red">PRET HYRJEN E KLIENTIT</span> : <span className="small">{o.payment_status === 'PAID' ? 'Pa llogari' : 'Krijohet pas pagesës'}</span>}
                {o.account_status === 'NEEDS_LOGIN' && <div className="small" style={{ marginTop: 6 }}>Ky email ka llogari. Blerja lidhet dhe dorëzohet vetëm pasi pronari të hyjë në llogari: mos e instaloni para kësaj.</div>}
                {o.delivery_method && !acct && <div className="small" style={{ marginTop: 6 }}>Udhëzimet: {o.delivery_method === 'TELEGRAM' ? 'Telegram' : 'Email'}</div>}</dd>
            </dl>
          </div>

          <div className="card">
            <h2 style={{ fontSize: 17, marginBottom: 14 }}>Foto e pagesës</h2>
            {proofs.length ? (
              <div className="row" style={{ gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                {proofs.map((p) => (
                  <a key={p.id} href={`/admin/proof/${p.id}`} target="_blank" rel="noopener" style={{ display: 'block' }}>
                    <img src={`/admin/proof/${p.id}`} alt={`Foto e pagesës, ${dt(p.created_at)}`} style={{ width: 180, height: 240, objectFit: 'contain', borderRadius: 14, border: '1px solid var(--line2)', background: '#06080C' }} />
                    <div className="small" style={{ marginTop: 4 }}>{dt(p.created_at)} · {Math.round(p.size_bytes / 1024)} KB</div>
                  </a>
                ))}
              </div>
            ) : <p className="small" style={{ margin: 0 }}>Klienti ende s'ka dërguar foto të pagesës.</p>}
            {o.crypto_network && o.crypto_address && <p className="small" style={{ margin: '12px 0 0' }}>Kontrollo te <a href={NETWORK_INFO[o.crypto_network as Network]?.addr(o.crypto_address)} target="_blank" rel="noopener">portofoli ({o.crypto_network}) ↗</a> që erdhën {Number(o.crypto_amount)} USDT, pastaj kliko "Shëno paguar".</p>}
          </div>

          <form key={o.updated_at} action={updateCustomer} className="card">
            {H('id', o.id)}
            <h2 style={{ fontSize: 17, marginBottom: 14 }}>Klienti</h2>
            <div className="form">
              <div><label htmlFor="name">Emri</label><input id="name" name="name" defaultValue={o.customer_name} required /></div>
              <div><label htmlFor="email">Email</label><input id="email" name="email" type="email" defaultValue={o.customer_email} required /></div>
              <div><label htmlFor="telegram">Telegram</label><input id="telegram" name="telegram" defaultValue={o.customer_telegram} required /></div>
              <div><label htmlFor="mt5">MT5 ID</label><input id="mt5" name="mt5" defaultValue={o.mt5_id || ''} /></div>
            </div>
            <div className="row" style={{ marginTop: 14, justifyContent: 'space-between' }}>
              <span className="small row" style={{ gap: 6 }}>Shkruaj: <Tg v={o.customer_telegram} /> · <a href={`mailto:${o.customer_email}`}>{o.customer_email}</a></span>
              <button className="btn">Ruaj</button>
            </div>
          </form>

          <div className="card">
            <h2 style={{ fontSize: 17, marginBottom: 14 }}>Statusi</h2>
            <div style={{ display: 'grid', gap: 14 }}>
              <form action={setPayment} className="row" style={{ alignItems: 'end' }}>
                {H('id', o.id)}
                <div style={{ flex: 1 }}><label htmlFor="ps">Pagesa</label>
                  <select key={o.payment_status} id="ps" name="status" defaultValue={o.payment_status}><option value="PENDING">Në pritje</option><option value="PAID">Paguar</option><option value="CANCELLED">Anuluar</option><option value="REFUNDED">Rimbursuar</option></select></div>
                <div style={{ flex: 1 }}><label htmlFor="ref">Ref. e pagesës</label><input id="ref" name="ref" placeholder="ID nga POK / kripto" /></div>
                <button className="btn">Ndrysho</button>
              </form>
              <form action={setInstall} className="row" style={{ alignItems: 'end' }}>
                {H('id', o.id)}
                <div style={{ flex: 1 }}><label htmlFor="is">Instalimi</label>
                  <select key={o.install_status} id="is" name="status" defaultValue={o.install_status}><option value="PENDING">Në pritje</option><option value="IN_PROGRESS">Në proces</option><option value="DONE">Instaluar</option></select></div>
                <button className="btn">Ndrysho</button>
              </form>
              <form action={assignOrder} className="row" style={{ alignItems: 'end' }}>
                {H('id', o.id)}
                <div style={{ flex: 1 }}><label htmlFor="as">Supporti</label>
                  <select key={String(o.assigned_to)} id="as" name="user" defaultValue={o.assigned_to ?? ''}><option value="">— pa caktim —</option>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
                <button className="btn">Cakto</button>
              </form>
            </div>
          </div>
        </div>

        <div className="card" style={{ alignSelf: 'start' }}>
          <h2 style={{ fontSize: 17, marginBottom: 14 }}>Historiku</h2>
          <form key={events.length} action={addNote} style={{ display: 'grid', gap: 8, marginBottom: 18 }}>
            {H('id', o.id)}
            <label htmlFor="note">Shto shënim</label>
            <textarea id="note" name="note" placeholder="p.sh. I dërgova skedarin, pret VPS-në…" />
            <button className="btn" style={{ justifySelf: 'end' }}>Ruaj shënimin</button>
          </form>
          <div className="timeline">
            {events.map((e) => (
              <div key={e.id} className="ev"><span className="dot" style={{ background: e.type === 'PAID' || e.type === 'INSTALLED' ? 'var(--green)' : e.type === 'NOTE' ? 'var(--blue)' : 'var(--red)' }} />
                <div><div><strong>{EV[e.type] || e.type}</strong>{e.message ? ` — ${e.message}` : ''}</div><div className="small">{dt(e.created_at)}{e.name ? ` · ${e.name}` : ''}</div></div></div>
            ))}
          </div>
        </div>
      </div>
      {me.role === 'OWNER' && (
        <form action={deleteOrders} className="card row" style={{ marginTop: 18, gap: 12, alignItems: 'center', flexWrap: 'wrap', borderColor: '#3A1A1E' }}>
          {H('ids', o.id)}{H('back', `/admin/orders/${o.id}`)}
          <span className="small">Fshi këtë porosi përgjithmonë, bashkë me historikun dhe fotot e pagesës.</span>
          <label className="row small" style={{ margin: 0, gap: 6, fontWeight: 500 }}><input type="checkbox" name="confirm" style={{ width: 16, minHeight: 16 }} /> Po, fshije</label>
          <button className="btn btn-sm" style={{ borderColor: '#5A2228', color: '#FF8A90' }}>Fshi porosinë</button>
        </form>
      )}
    </>
  );
}
