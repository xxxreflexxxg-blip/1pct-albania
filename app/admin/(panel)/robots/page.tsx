import { requireOwner } from '@/lib/auth';
import { q } from '@/lib/db';
import { addRobot, saveRobot } from '../actions';

type R = { id: number; slug: string; name: string; entries: number; pair: string; price_cents: number; pay_link_pok: string | null; whop_plan_id: string | null; pay_link_crypto: string | null; image_url: string | null; active: boolean; sort_order: number; sold: number };

function Fields({ r }: { r?: R }) {
  const k = r ? String(r.id) : 'new';
  return (
    <div className="form">
      <div><label htmlFor={`n${k}`}>Emri</label><input id={`n${k}`} name="name" defaultValue={r?.name} required /></div>
      <div><label htmlFor={`e${k}`}>Entry</label><input id={`e${k}`} name="entries" type="number" min={1} defaultValue={r?.entries ?? 1} required /></div>
      <div><label htmlFor={`p${k}`}>Çifti</label><input id={`p${k}`} name="pair" defaultValue={r?.pair ?? 'XAUUSD'} required /></div>
      <div><label htmlFor={`c${k}`}>Çmimi (€, 0 = falas)</label><input id={`c${k}`} name="price" type="number" min={0} step="0.01" defaultValue={r ? r.price_cents / 100 : 0} required /></div>
      <div style={{ gridColumn: 'span 2' }}><label htmlFor={`k${k}`}>Whop: linku i checkout-it ose plan ID</label><input id={`k${k}`} name="whop" defaultValue={r?.pay_link_pok ?? r?.whop_plan_id ?? ''} placeholder="https://whop.com/checkout/plan_… ose plan_…" />
        <div className="small" style={{ marginTop: 4 }}>{r?.whop_plan_id ? <>Plani: <span className="mono">{r.whop_plan_id}</span> · konfirmim automatik kur janë vendosur çelësat e Whop</> : r?.pay_link_pok ? '⚠️ Linku nuk ka plan ID (plan_…), prandaj pagesa nuk konfirmohet automatikisht.' : 'Whop → produkti → plani → Copy checkout link'}</div></div>
      <div style={{ gridColumn: 'span 2' }}><label htmlFor={`y${k}`}>Linku i pagesës kripto</label><input id={`y${k}`} name="crypto" defaultValue={r?.pay_link_crypto ?? ''} placeholder="https://… (ose bosh: krijohet automatikisht më vonë)" /></div>
      <div style={{ gridColumn: 'span 2' }}><label htmlFor={`i${k}`}>Foto</label><input id={`i${k}`} name="image" defaultValue={r?.image_url ?? ''} placeholder="/img/... ose https://…" /></div>
      <div><label htmlFor={`s${k}`}>Renditja</label><input id={`s${k}`} name="sort" type="number" defaultValue={r?.sort_order ?? 9} /></div>
      <label className="row" style={{ margin: 0, fontWeight: 500, alignSelf: 'center' }}><input type="checkbox" name="active" defaultChecked={r ? r.active : true} style={{ width: 18, minHeight: 18 }} /> Aktiv në faqe</label>
    </div>
  );
}

export default async function Robots({ searchParams }: { searchParams: { ok?: string } }) {
  await requireOwner();
  const robots = await q<R>(`SELECT r.*, (SELECT count(*)::int FROM orders o WHERE o.robot_id = r.id AND o.payment_status = 'PAID') AS sold FROM robots r ORDER BY sort_order, id`);
  return (
    <>
      <div className="top"><div><h1>Robotët</h1><p className="sub">Çmimet dhe linket e pagesës. Çmimi në Whop duhet të jetë i njëjtë me çmimin këtu.</p></div></div>
      {searchParams.ok && <div className="ok">U ruajt.</div>}
      <div className="grid">
        {robots.map((r) => (
          <form key={r.id} action={saveRobot} className="card">
            <input type="hidden" name="id" value={r.id} />
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
              <div className="row" style={{ gap: 12 }}>
                {r.image_url && <img src={r.image_url} alt="" width={44} height={55} style={{ objectFit: 'cover', borderRadius: 10, border: '1px solid var(--line2)' }} />}
                <div><h2 style={{ fontSize: 18 }}>{r.name}</h2><div className="small mono">{r.slug} · {r.sold} të shitur</div></div>
              </div>
              <div className="row">{!r.active && <span className="b b-gray">JOAKTIV</span>}{!r.pay_link_pok && !r.whop_plan_id && r.price_cents > 0 && <span className="b b-gold">PA WHOP</span>}<button className="btn btn-red">Ruaj</button></div>
            </div>
            <Fields r={r} />
          </form>
        ))}
        <details className="card">
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>+ Shto robot të ri</summary>
          <form action={addRobot} style={{ marginTop: 16 }}>
            <Fields />
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}><button className="btn btn-red">Shto robotin</button></div>
          </form>
        </details>
      </div>
    </>
  );
}
