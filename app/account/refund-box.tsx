'use client';
import { useEffect, useState } from 'react';

const fmt = (ms: number) => { const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; };

/** Numërimi mbrapsht i afatit të rimbursimit; kur arrin 0, butoni fiket menjëherë (edhe pa rifreskuar faqen). */
export function RefundCountdown({ deadline, compact = false }: { deadline: string; compact?: boolean }) {
  const end = new Date(deadline).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (now == null) return <span className="mono">…</span>;
  const ms = end - now;
  if (ms <= 0) return <span className="b b-red">Refund period ended</span>;
  return <span className={`b ${ms < 12 * 3600000 ? 'b-gold' : 'b-green'}`} style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(ms)}{compact ? '' : ' left'}</span>;
}

export function RefundForm({ number, deadline, action }: { number: number; deadline: string | null; action: (fd: FormData) => Promise<void> }) {
  const end = deadline ? new Date(deadline).getTime() : null;
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('CHANGE_OF_MIND');
  useEffect(() => { if (!end) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [end]);
  const expired = end != null && now >= end;
  if (expired) return (<div style={{ display: 'grid', gap: 8 }}>
    <button type="button" className="btn" disabled aria-disabled="true" style={{ opacity: 0.45, cursor: 'not-allowed', justifySelf: 'start' }}>Request a refund</button>
    <p className="small" style={{ margin: 0 }}>The 72-hour refund period has ended. If the robot is defective or not as described, contact support — your statutory rights are not affected.</p>
  </div>);
  if (!open) return <button type="button" className="btn btn-red" style={{ justifySelf: 'start' }} onClick={() => setOpen(true)}>Request a refund</button>;
  return (<form action={action} style={{ display: 'grid', gap: 12 }}>
    <input type="hidden" name="number" value={number} />
    <div><label htmlFor="reason">Reason</label>
      <select id="reason" name="reason" value={reason} onChange={(e) => setReason(e.target.value)}>
        <option value="CHANGE_OF_MIND">I changed my mind</option><option value="DEFECT">The robot does not work / is not as described</option><option value="NON_DELIVERY">I did not receive the robot or installation</option>
      </select></div>
    <div><label htmlFor="message">{reason === 'CHANGE_OF_MIND' ? 'Message (optional)' : 'Describe the problem'}</label>
      <textarea id="message" name="message" rows={3} maxLength={1000} minLength={reason === 'CHANGE_OF_MIND' ? 0 : 10} required={reason !== 'CHANGE_OF_MIND'} /></div>
    <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontWeight: 500 }}><input type="checkbox" name="confirm" required style={{ width: 18, minHeight: 18, marginTop: 3 }} />
      <span>I request a refund for order GG-{number}. I understand that after installation a 20% installation and service fee (plus legally non-refundable taxes) may be deducted, as set out in the Terms of Service, and that the licence will be deactivated.</span></label>
    <div className="row" style={{ gap: 8 }}><button className="btn btn-red" disabled={expired}>Send refund request</button><button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button></div>
  </form>);
}
