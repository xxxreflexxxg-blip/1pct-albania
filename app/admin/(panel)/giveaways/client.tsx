'use client';
import { useState } from 'react';
import { useFormStatus } from 'react-dom';

type Act = (fd: FormData) => Promise<{ ok: boolean; url?: string; message?: string }>;
function Go({ n }: { n: number }) {
  const { pending } = useFormStatus();
  return <button className="btn btn-red" style={{ minHeight: 48, padding: '0 22px', fontSize: 15 }} disabled={pending || n === 0} data-confirm-draw>{pending ? 'Duke zgjedhur…' : 'Yes, close & pick the winner'}</button>;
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
export function RedrawForm({ id, claimDays, eligible, action }: { id: number; claimDays: number; eligible: number; action: Act }) {
  const { msg, run } = useRun(action);
  return (<form action={run} className="form" style={{ marginTop: 10 }}>
    <input type="hidden" name="id" value={id} />
    <div><label htmlFor="rc">Arsyeja</label><select id="rc" name="cause"><option value="UNCLAIMED">Nuk e mori çmimin në afat ({claimDays} ditë)</option><option value="DISQUALIFIED">Fituesi skualifikohet (shkelje e rregullave)</option></select></div>
    <div style={{ gridColumn: '1 / -1' }}><label htmlFor="rr">Shpjegimi (ruhet në histori)</label><input id="rr" name="reason" required minLength={5} maxLength={500} /></div>
    {msg && <div className="alert" style={{ gridColumn: '1 / -1', margin: 0 }}>{msg}</div>}
    <div><SubmitOnce className="btn btn-red" confirmText="Short i ri? Fituesi aktual anulohet (historia ruhet) dhe zgjidhet një fitues i ri nga pjesëmarrësit e mbetur.">Bëj shortin e ri</SubmitOnce></div>
    <p className="small" style={{ gridColumn: '1 / -1', margin: 0 }}>{eligible.toLocaleString('en')} pjesëmarrës të mbetur. Fituesit e mëparshëm nuk marrin pjesë përsëri.</p>
  </form>);
}

/** Butoni i madh i shortit me dritare konfirmimi. Shorti bëhet në server; këtu vetëm konfirmohet. */
export function DrawButton({ id, eligible, action }: { id: number; eligible: number; action: Act }) {
  const [open, setOpen] = useState(false);
  const { msg, run } = useRun(action);
  return (<>
    <button type="button" className="gw-draw-btn" onClick={() => setOpen(true)} disabled={eligible === 0} data-draw>
      <span aria-hidden="true">🎲</span> PICK RANDOM WINNER
    </button>
    {open && (
      <div role="dialog" aria-modal="true" aria-labelledby="dm-t" style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'grid', placeItems: 'center', padding: 16, background: '#000B', backdropFilter: 'blur(6px)' }} onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
        <div className="card" style={{ maxWidth: 520, width: '100%', padding: 28, borderColor: '#5A4718', boxShadow: '0 40px 120px -40px #000, 0 0 60px -30px #E9B949' }}>
          <div style={{ fontSize: 40 }} aria-hidden="true">🎲</div>
          <h2 id="dm-t" style={{ fontSize: 22, margin: '8px 0 10px' }}>Confirm the draw</h2>
          <p style={{ fontSize: 16, margin: 0 }}>Are you sure you want to close registrations and randomly select a winner from <b style={{ color: 'var(--gold)' }}>{eligible.toLocaleString('en')}</b> eligible participants?</p>
          <p className="small" style={{ marginTop: 10 }}>Regjistrimet mbyllen menjëherë, lista ngrihet dhe fituesi ruhet përgjithmonë para animacionit. Nuk mund të ndryshohet.</p>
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
