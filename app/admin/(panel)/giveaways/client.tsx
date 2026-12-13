'use client';
import { useState } from 'react';
import { useFormStatus } from 'react-dom';

type Act = (fd: FormData) => Promise<{ ok: boolean; url?: string; message?: string }>;
function Go({ n }: { n: number }) {
  const { pending } = useFormStatus();
  return <button className="btn btn-red" style={{ minHeight: 48, padding: '0 22px', fontSize: 15 }} disabled={pending || n === 0} data-confirm-draw>{pending ? 'Duke zgjedhur…' : 'Yes, close & pick'}</button>;
}
/** Thërret veprimin në server dhe hap ekranin live si faqe krejt të re (pa të dhënat private të panelit në shfletues). */
function useRun(action: Act) {
  const [msg, setMsg] = useState('');
  const run = async (fd: FormData) => {
    setMsg('');
    const r = await action(fd);
    if (r.ok && r.url) window.location.assign(r.url); else setMsg(r.message || 'Diçka shkoi keq.');
  };
  return { msg, run };
}
export function RedrawForm({ id, slot, claimDays, eligible, action }: { id: number; slot: number; claimDays: number; eligible: number; action: Act }) {
  const { msg, run } = useRun(action);
  return (<form action={run} className="form" style={{ marginTop: 10 }}>
    <input type="hidden" name="id" value={id} /><input type="hidden" name="slot" value={slot} />
    <div><label htmlFor={`rc${slot}`}>Arsyeja</label><select id={`rc${slot}`} name="cause"><option value="UNCLAIMED">Nuk e mori çmimin në afat ({claimDays} ditë)</option><option value="DISQUALIFIED">Fituesi skualifikohet (shkelje e rregullave)</option></select></div>
    <div style={{ gridColumn: '1 / -1' }}><label htmlFor={`rr${slot}`}>Shpjegimi (ruhet në histori)</label><input id={`rr${slot}`} name="reason" required minLength={5} maxLength={500} /></div>
    {msg && <div className="alert" style={{ gridColumn: '1 / -1', margin: 0 }}>{msg}</div>}
    <div><SubmitOnce className="btn btn-red" confirmText="Short i ri për këtë dhuratë? Fituesi aktual anulohet (historia ruhet) dhe zgjidhet një fitues i ri nga pjesëmarrësit që nuk kanë fituar.">Bëj shortin e ri</SubmitOnce></div>
    <p className="small" style={{ gridColumn: '1 / -1', margin: 0 }}>{eligible.toLocaleString('en')} pjesëmarrës të mbetur. Ata që kanë fituar nuk marrin pjesë përsëri.</p>
  </form>);
}

/** Butoni i madh i shortit me dritare konfirmimi. Shorti bëhet në server; këtu vetëm konfirmohet. */
export function DrawButton({ id, eligible, winners = 1, action }: { id: number; eligible: number; winners?: number; action: Act }) {
  const [open, setOpen] = useState(false);
  const { msg, run } = useRun(action);
  return (<>
    <button type="button" className="gw-draw-btn" onClick={() => setOpen(true)} disabled={eligible === 0} data-draw>
      <span aria-hidden="true">🎲</span> {winners > 1 ? `PICK ${winners} RANDOM WINNERS` : 'PICK RANDOM WINNER'}
    </button>
    {open && (
      <div role="dialog" aria-modal="true" aria-labelledby="dm-t" style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'grid', placeItems: 'center', padding: 16, background: '#000B', backdropFilter: 'blur(6px)' }} onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
        <div className="card" style={{ maxWidth: 520, width: '100%', padding: 28, borderColor: '#5A4718', boxShadow: '0 40px 120px -40px #000, 0 0 60px -30px #E9B949' }}>
          <div style={{ fontSize: 40 }} aria-hidden="true">🎲</div>
          <h2 id="dm-t" style={{ fontSize: 22, margin: '8px 0 10px' }}>Confirm the draw</h2>
          <p style={{ fontSize: 16, margin: 0 }}>Are you sure you want to close registrations and randomly select {winners > 1 ? <><b style={{ color: 'var(--gold)' }}>{Math.min(winners, eligible)}</b> winners</> : 'a winner'} from <b style={{ color: 'var(--gold)' }}>{eligible.toLocaleString('en')}</b> eligible participants?</p>
          {winners > eligible && <p className="alert" style={{ marginTop: 10 }}>Ke {winners} dhurata, por vetëm {eligible} pjesëmarrës: {winners - eligible} dhurata do mbeten pa fitues.</p>}
          <p className="small" style={{ marginTop: 10 }}>Regjistrimet mbyllen menjëherë, lista ngrihet dhe fituesit ruhen përgjithmonë para animacionit. Çdo person fiton maksimumi një dhuratë.</p>
          {msg && <div className="alert" style={{ marginTop: 14 }}>{msg}</div>}
          <form action={run} className="row" style={{ marginTop: 18 }}>
            <input type="hidden" name="id" value={id} />
            <Go n={eligible} />
            <button type="button" className="btn" style={{ minHeight: 48 }} onClick={() => setOpen(false)}>Anulo</button>
          </form>
        </div>
      </div>
    )}
  </>);
}

export function SubmitOnce({ children, className = 'btn btn-sm', confirmText }: { children: React.ReactNode; className?: string; confirmText?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending} onClick={(e) => { if (confirmText && !window.confirm(confirmText)) e.preventDefault(); }}>{children}</button>;
}

type PRow = { name: string; quantity: number; value: string };
/** Lista e dhuratave: shto sa të duash. Çdo dhuratë: emri, sa fitues (×), vlera opsionale. */
export function PrizesEditor({ initial, locked }: { initial: PRow[]; locked?: boolean }) {
  const [rows, setRows] = useState<PRow[]>(initial.length ? initial : [{ name: '', quantity: 1, value: '' }]);
  const set = (i: number, k: keyof PRow, v: string | number) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const total = rows.reduce((n, r) => n + (r.name.trim() ? Math.max(1, Number(r.quantity) || 1) : 0), 0);
  return (<div style={{ display: 'grid', gap: 8 }} data-prizes>
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 90px 120px 40px', gap: 8 }} className="small">
      <span>Dhurata</span><span>Sa fitues</span><span>Vlera € (opsionale)</span><span />
    </div>
    {rows.map((r, i) => (
      <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 90px 120px 40px', gap: 8, alignItems: 'center' }}>
        <input name="p_name" value={r.name} onChange={(e) => set(i, 'name', e.target.value)} placeholder={['p.sh. 500$ CASH', 'p.sh. PS5', 'p.sh. iPhone 16', 'p.sh. Propfirm 100K'][i % 4]} maxLength={140} required={i === 0} disabled={locked} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span className="small">×</span><input name="p_qty" type="number" min={1} max={1000} value={r.quantity} onChange={(e) => set(i, 'quantity', e.target.value)} disabled={locked} /></div>
        <input name="p_value" inputMode="decimal" value={r.value} onChange={(e) => set(i, 'value', e.target.value)} placeholder="—" disabled={locked} />
        <button type="button" className="btn btn-sm" aria-label="Hiq dhuratën" disabled={locked || rows.length === 1} onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button>
      </div>
    ))}
    {locked ? <p className="small" style={{ margin: 0 }}>Shorti është bërë: dhuratat nuk ndryshohen më.</p> : (
      <div className="row"><button type="button" className="btn btn-sm" onClick={() => setRows([...rows, { name: '', quantity: 1, value: '' }])} data-add-prize>+ Shto dhuratë</button>
        <span className="small">{total} fitues gjithsej · secili person fiton maksimumi një dhuratë</span></div>
    )}
  </div>);
}
