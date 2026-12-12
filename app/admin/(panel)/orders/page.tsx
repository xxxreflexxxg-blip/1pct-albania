import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { dt, money } from '@/lib/format';
import { ORDER_SELECT, type OrderRow } from '@/lib/orders';
import { InstallBadge, MethodBadge, PayBadge, Tg } from '@/components/ui';
import { deleteOrders, deleteSamples, setInstall, setPayment } from '../actions';

type SP = { pay?: string; install?: string; method?: string; robot?: string; q?: string; mine?: string; ok?: string; n?: string; err?: string; skip?: string };

export default async function Orders(props: { searchParams: Promise<SP> }) {
  const sp = await props.searchParams;
  const s = await requireUser();
  const where: string[] = []; const p: unknown[] = [];
  if (sp.pay) { p.push(sp.pay); where.push(`o.payment_status = $${p.length}`); }
  if (sp.install === 'open') where.push(`o.payment_status = 'PAID' AND o.install_status <> 'DONE'`);
  else if (sp.install) { p.push(sp.install); where.push(`o.install_status = $${p.length}`); }
  if (sp.method) { p.push(sp.method); where.push(`o.payment_method = $${p.length}`); }
  if (sp.robot) { p.push(Number(sp.robot)); where.push(`o.robot_id = $${p.length}`); }
  if (sp.mine) { p.push(s.uid); where.push(`o.assigned_to = $${p.length}`); }
  if (sp.q) {
    p.push('%' + sp.q.trim().replace(/^#?gg-?/i, '') + '%');
    where.push(`(o.customer_name ILIKE $${p.length} OR o.customer_email ILIKE $${p.length} OR o.customer_telegram ILIKE $${p.length} OR o.number::text ILIKE $${p.length} OR COALESCE(o.mt5_id,'') ILIKE $${p.length})`);
  }
  const rows = await q<OrderRow>(`${ORDER_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY o.created_at DESC LIMIT 200`, p);
  const robots = await q<{ id: number; name: string }>('SELECT id, name FROM robots ORDER BY sort_order');
  const samples = rows.some((r) => r.is_sample) || (await q('SELECT 1 FROM orders WHERE is_sample LIMIT 1')).length > 0;

  const link = (patch: Partial<SP>) => {
    const u = new URLSearchParams(Object.entries({ ...sp, ok: undefined, n: undefined, err: undefined, skip: undefined, ...patch }).filter(([, v]) => v) as [string, string][]);
    return '/admin/orders' + (u.toString() ? '?' + u : '');
  };
  const here = link({});
  const chip = (label: string, patch: Partial<SP>, on: boolean) => <Link className={'chip' + (on ? ' on' : '')} href={link(patch)}>{label}</Link>;

  return (
    <>
      <div className="top">
        <div><h1>Porositë</h1><p className="sub">{rows.length} porosi{rows.length === 200 ? ' (200 të fundit)' : ''}</p></div>
        <div className="row">
          {samples && s.role === 'OWNER' && <form action={deleteSamples}><button className="btn">Fshi shembujt</button></form>}
          <Link href="/admin/orders/new" className="btn btn-red">+ Porosi me dorë</Link>
        </div>
      </div>
      {sp.ok === 'samples' && <div className="ok">Porositë shembull u fshinë.</div>}
      {sp.ok === 'deleted' && <div className="ok">U fshinë {sp.n || 0} porosi.{sp.skip ? ` ${sp.skip} porosi të paguara u ruajtën, sepse kanë pranimin e kushteve (provë për mosmarrëveshje pagesash).` : ''}</div>}
      {sp.err === 'auto' && <div className="alert">Pagesat me Whop dhe USDT konfirmohen vetëm automatikisht. Me dorë mund t'i ndryshojë vetëm owner-i.</div>}
      {sp.ok === 'confirm' && <div className="alert">Për të fshirë, shëno kutinë "Po, fshiji përgjithmonë".</div>}

      <form className="row" style={{ marginBottom: 12 }}>
        {Object.entries(sp).filter(([k, v]) => v && k !== 'q' && k !== 'ok' && k !== 'n' && k !== 'err' && k !== 'skip').map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <input name="q" defaultValue={sp.q} placeholder="Kërko: emër, email, Telegram, nr. porosie, MT5 ID" aria-label="Kërko" style={{ maxWidth: 420 }} />
        <button className="btn">Kërko</button>
      </form>
      <div className="filters">
        {chip('Të gjitha', { pay: undefined, install: undefined, method: undefined, mine: undefined }, !sp.pay && !sp.install && !sp.method && !sp.mine)}
        {chip('Pagesë në pritje', { pay: sp.pay === 'PENDING' ? undefined : 'PENDING' }, sp.pay === 'PENDING')}
        {chip('Paguar', { pay: sp.pay === 'PAID' ? undefined : 'PAID' }, sp.pay === 'PAID')}
        {chip('Instalim i hapur', { install: sp.install === 'open' ? undefined : 'open' }, sp.install === 'open')}
        {chip('Instaluar', { install: sp.install === 'DONE' ? undefined : 'DONE' }, sp.install === 'DONE')}
        {chip('Falas', { method: sp.method === 'FREE' ? undefined : 'FREE' }, sp.method === 'FREE')}
        {chip('Të miat', { mine: sp.mine ? undefined : '1' }, !!sp.mine)}
        {robots.map((r) => chip(r.name, { robot: sp.robot === String(r.id) ? undefined : String(r.id) }, sp.robot === String(r.id)))}
      </div>

      {s.role === 'OWNER' && rows.length > 0 && (
        <form id="bulk" key={`${rows.length}-${sp.ok || ""}-${sp.n || ""}`} action={deleteOrders} className="card row" style={{ gap: 12, marginBottom: 12, padding: '12px 16px', alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="hidden" name="back" value={here} />
          <span className="small">Fshirja: shëno porositë në tabelë.</span>
          <label className="row small" style={{ margin: 0, gap: 6, fontWeight: 500 }}><input type="checkbox" name="confirm" style={{ width: 16, minHeight: 16 }} /> Po, fshiji përgjithmonë</label>
          <button className="btn btn-sm">Fshi të shënuarat</button>
        </form>
      )}
      {s.role === 'OWNER' && rows.length > 0 && (
        <form key={`all-${rows.length}-${sp.ok || ''}`} action={deleteOrders} className="card row" style={{ gap: 12, marginBottom: 12, padding: '10px 16px', alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="hidden" name="back" value={here} />
          <input type="hidden" name="all" value={rows.map((r) => r.id).join(',')} />
          <span className="small">Ose fshi të gjitha porositë që shfaqen me filtrat aktualë.</span>
          <label className="row small" style={{ margin: 0, gap: 6, fontWeight: 500 }}><input type="checkbox" name="confirm" style={{ width: 16, minHeight: 16 }} /> Po, fshiji të gjitha përgjithmonë</label>
          <button className="btn btn-sm" style={{ borderColor: '#5A2228', color: '#FF8A90' }}>Fshi të gjitha që shfaqen ({rows.length})</button>
        </form>
      )}

      <div className="tblwrap">
        <table className="tbl">
          <thead><tr>{s.role === 'OWNER' && <th style={{ width: 28 }}><span className="sr-only">Zgjidh</span></th>}<th>Nr.</th><th>Klienti</th><th>Roboti</th><th>Pagesa</th><th>Instalimi</th><th>Supporti</th><th>Data</th><th></th></tr></thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                {s.role === 'OWNER' && <td><input type="checkbox" form="bulk" name="ids" value={o.id} aria-label={`Zgjidh #GG-${o.number}`} style={{ width: 16, minHeight: 16 }} /></td>}
                <td><Link href={`/admin/orders/${o.id}`} className="mono">#GG-{o.number}</Link>{o.is_sample && <div className="small">shembull</div>}</td>
                <td><div>{o.customer_name}</div><div className="small"><Tg v={o.customer_telegram} linked={!!o.telegram_chat_id} /></div>{o.mt5_id && <div className="small mono">MT5 {o.mt5_id}</div>}</td>
                <td>{o.robot_name}<div className="small mono">{money(o.amount_cents, o.currency)}{o.crypto_amount ? ` · ${Number(o.crypto_amount)} USDT` : ''}</div>{o.proofs > 0 && o.payment_status === 'PENDING' && <div><span className="b b-blue" style={{ marginTop: 4 }}>FOTO E PAGESËS ✓</span></div>}</td>
                <td><div className="row" style={{ gap: 6 }}><PayBadge s={o.payment_status} m={o.payment_method} by={o.paid_by} /><MethodBadge m={o.payment_method} n={o.crypto_network} /></div></td>
                <td><InstallBadge s={o.install_status} /></td>
                <td className="small">{o.assigned_name || '—'}</td>
                <td className="small">{dt(o.created_at)}</td>
                <td>
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    {o.payment_status === 'PENDING' && (s.role === 'OWNER' || !['WHOP', 'CRYPTO'].includes(o.payment_method)) && (
                      <form action={setPayment}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="status" value="PAID" /><input type="hidden" name="back" value={here} /><button className="btn btn-sm btn-red">{o.payment_method === 'FREE' ? 'Verifiko' : 'Shëno paguar'}</button></form>
                    )}
                    {o.payment_status === 'PAID' && o.install_status !== 'DONE' && (
                      <form action={setInstall}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="status" value={o.install_status === 'PENDING' ? 'IN_PROGRESS' : 'DONE'} /><input type="hidden" name="back" value={here} /><button className="btn btn-sm">{o.install_status === 'PENDING' ? 'Nis instalimin' : 'Shëno instaluar'}</button></form>
                    )}
                    <Link href={`/admin/orders/${o.id}`} className="btn btn-sm">Hap</Link>
                  </div>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={9} className="small">Asnjë porosi me këto filtra.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
