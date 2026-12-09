import { requireOwner } from '@/lib/auth';
import { q } from '@/lib/db';
import { NETWORKS, NETWORK_INFO, getSettings, usdtAmount } from '@/lib/settings';
import { money } from '@/lib/format';
import { saveSettings } from '../actions';

export default async function Settings({ searchParams }: { searchParams: { ok?: string; err?: string } }) {
  await requireOwner();
  const st = await getSettings();
  const rate = Number(st.usdt_rate || '1');
  const robots = await q<{ name: string; price_cents: number }>('SELECT name, price_cents FROM robots WHERE active AND price_cents > 0 ORDER BY sort_order');
  const err = searchParams.err;
  return (
    <>
      <div className="top"><div><h1>Cilësimet</h1><p className="sub">Adresat ku klientët dërgojnë USDT. Rrjetet pa adresë nuk shfaqen si opsion në faqe.</p></div></div>
      {searchParams.ok && <div className="ok">U ruajt.</div>}
      {err === 'rate' && <div className="alert">Kursi duhet të jetë një numër midis 0.5 dhe 2 (p.sh. 1.08).</div>}
      {err && err !== 'rate' && <div className="alert">Adresa {NETWORK_INFO[err as keyof typeof NETWORK_INFO]?.label} nuk duket e saktë. Kontrolloje dhe provo përsëri.</div>}

      <form action={saveSettings} className="card" style={{ maxWidth: 900 }}>
        <h2 style={{ fontSize: 17, marginBottom: 6 }}>Portofolet USDT</h2>
        <p className="small" style={{ margin: '0 0 16px' }}>Kopjo adresën nga Binance / Trust Wallet për <strong>të njëjtin rrjet</strong>. Një adresë e gabuar ose rrjet i gabuar = paratë humbasin.</p>
        <div style={{ display: 'grid', gap: 14 }}>
          {NETWORKS.map((n) => (
            <div key={n}>
              <label htmlFor={n}>{NETWORK_INFO[n].label} <span className="small">· rrjeti {NETWORK_INFO[n].chain}{n === 'TRC20' ? ' · adresa fillon me T' : ' · adresa fillon me 0x'}</span></label>
              <input id={n} name={`wallet_${n}`} defaultValue={st[`wallet_${n}`] || ''} placeholder={n === 'TRC20' ? 'T…' : '0x…'} className="mono" style={{ fontFamily: 'JetBrains Mono, monospace' }} />
              {st[`wallet_${n}`] && <div className="small" style={{ marginTop: 4 }}><a href={NETWORK_INFO[n].addr(st[`wallet_${n}`])} target="_blank" rel="noopener">Shiko adresën te eksploruesi →</a></div>}
            </div>
          ))}
        </div>
        <h2 style={{ fontSize: 17, margin: '26px 0 6px' }}>Kursi EUR → USDT</h2>
        <p className="small" style={{ margin: '0 0 12px' }}>Çmimet janë në euro. Klienti sheh shumën në USDT = çmimi × kursi, e rrumbullakosur lart.</p>
        <div className="row" style={{ alignItems: 'end' }}>
          <div style={{ width: 180 }}><label htmlFor="rate">1 EUR =</label><input id="rate" name="usdt_rate" defaultValue={st.usdt_rate || '1.08'} inputMode="decimal" /></div>
          <span className="small" style={{ paddingBottom: 12 }}>USDT</span>
        </div>
        <div className="row small" style={{ marginTop: 12, gap: 16 }}>
          {robots.map((r) => <span key={r.name}>{r.name}: {money(r.price_cents)} → <strong className="mono">{usdtAmount(r.price_cents, rate)} USDT</strong></span>)}
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 18 }}><button className="btn btn-red">Ruaj</button></div>
      </form>
    </>
  );
}
