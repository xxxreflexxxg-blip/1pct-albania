'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

/* ---------- SHA-256 (për CAPTCHA-n proof-of-work; sinkron dhe i shpejtë) ---------- */
const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
const W = new Uint32Array(64);
function sha256First(bytes: Uint8Array): number {
  const l = bytes.length, nb = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(nb);
  m.set(bytes); m[l] = 0x80;
  const bits = l * 8; m[nb - 4] = bits >>> 24; m[nb - 3] = bits >>> 16; m[nb - 2] = bits >>> 8; m[nb - 1] = bits;
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a, h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  for (let o = 0; o < nb; o += 64) {
    for (let i = 0; i < 16; i++) W[i] = (m[o + i * 4] << 24) | (m[o + i * 4 + 1] << 16) | (m[o + i * 4 + 2] << 8) | m[o + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const a = W[i - 15], b = W[i - 2];
      W[i] = (((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)) + W[i - 7] + (((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10)) + W[i - 16];
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
      const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
  }
  return h0 >>> 0; // mjaftojnë 32 bitet e para për numërimin e zerove
}
async function solve(challenge: string, bits: number): Promise<string> {
  const enc = new TextEncoder();
  const need = bits; // bits ≤ 32
  for (let n = 0; ; n++) {
    if (Math.clz32(sha256First(enc.encode(`${challenge}:${n}`))) >= need) return String(n);
    if (n % 3000 === 2999) await new Promise((r) => setTimeout(r, 0)); // mos e blloko faqen
  }
}

/* ---------- numëruesi live ---------- */
export function LiveCount({ slug, initial, label = 'participants' }: { slug: string; initial: number; label?: string }) {
  const [n, setN] = useState(initial);
  const [shown, setShown] = useState(initial);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try { const r = await fetch(`/api/giveaways/${slug}/stats`, { cache: 'no-store' }); if (r.ok) { const d = await r.json(); if (!stop && typeof d.participants === 'number') setN(d.participants); } } catch {}
    };
    const t = setInterval(tick, 10000);
    const onJoin = () => tick();
    window.addEventListener('gw-joined', onJoin);
    return () => { stop = true; clearInterval(t); window.removeEventListener('gw-joined', onJoin); };
  }, [slug]);
  useEffect(() => {
    if (shown === n) return;
    const t = setTimeout(() => setShown((s) => s + Math.sign(n - s) * Math.max(1, Math.floor(Math.abs(n - s) / 8))), 40);
    return () => clearTimeout(t);
  }, [n, shown]);
  return <span className="gw-count" aria-live="polite"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 010 7M21 20c0-2.6-1.6-4.8-4-5.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg><b>{shown.toLocaleString('en')}</b> {label}</span>;
}

/* ---------- numërimi mbrapsht ---------- */
export function Countdown({ to, label }: { to: string; label?: string }) {
  const end = new Date(to).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const ms = Math.max(0, end - (now ?? end));
  const parts: [number, string][] = [[Math.floor(ms / 86400000), 'DAYS'], [Math.floor(ms / 3600000) % 24, 'HRS'], [Math.floor(ms / 60000) % 60, 'MIN'], [Math.floor(ms / 1000) % 60, 'SEC']];
  return (<div>
    {label && <div className="mono" style={{ fontSize: 11, letterSpacing: 1.5, color: '#7887A0', marginBottom: 6 }}>{label}</div>}
    <div className="gw-cd" role="timer">{parts.map(([v, k]) => <span key={k}><b>{now == null ? '--' : String(v).padStart(2, '0')}</b><small>{k}</small></span>)}</div>
  </div>);
}

export function CopyLink({ url }: { url: string }) {
  const [ok, setOk] = useState(false);
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ url }); return; } catch {} }
    try { await navigator.clipboard.writeText(url); setOk(true); setTimeout(() => setOk(false), 1800); } catch {}
  };
  return <button type="button" className="gw-btn ghost sm" onClick={share}>{ok ? '✓ Link copied' : '↗ Share'}</button>;
}

/* ---------- pjesëmarrja ---------- */
type TS = { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void };
export function JoinGiveaway({ slug, title, prize, rulesAnchor = '#rules', disabledText, big = true }: { slug: string; title: string; prize: string; rulesAnchor?: string; disabledText?: string | null; big?: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ field?: string; message: string } | null>(null);
  const [done, setDone] = useState<{ ticket: string; pending: boolean } | null>(null);
  const [f, setF] = useState({ name: '', email: '', telegram: '', agree: false, website: '' });
  const cap = useRef<{ challenge: string; bits: number; turnstile: string | null; solution?: Promise<string> } | null>(null);
  const tsToken = useRef('');
  const tsBox = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLInputElement>(null);

  const prepare = useCallback(async () => {
    cap.current = null;
    const r = await fetch(`/api/giveaways/${slug}/challenge`, { cache: 'no-store' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setErr({ message: d.error || 'Could not load the security check. Please refresh the page.' }); return; }
    cap.current = { challenge: d.challenge, bits: d.bits, turnstile: d.turnstile, solution: solve(d.challenge, d.bits) };
    if (d.turnstile && tsBox.current) {
      const w = window as unknown as { turnstile?: TS };
      const render = () => { tsBox.current!.innerHTML = ''; w.turnstile!.render(tsBox.current!, { sitekey: d.turnstile, theme: 'dark', callback: (t: string) => { tsToken.current = t; } }); };
      if (w.turnstile) render();
      else { const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onload = render; document.head.appendChild(s); }
    }
  }, [slug]);

  useEffect(() => {
    if (!open) return;
    if (!done) { prepare(); setTimeout(() => first.current?.focus(), 80); }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) setOpen(false); };
    document.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = ''; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErr(null);
    if (!f.agree) { setErr({ field: 'agree', message: 'Please accept the giveaway rules and privacy notice.' }); return; }
    setBusy(true);
    try {
      if (!cap.current) await prepare();
      const c = cap.current;
      if (!c) { setBusy(false); return; }
      const solution = await c.solution!;
      const r = await fetch(`/api/giveaways/${slug}/enter`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, challenge: c.challenge, solution, turnstile: tsToken.current }) });
      const d = await r.json().catch(() => ({ message: 'Something went wrong. Please try again.' }));
      if (r.ok && d.ok) { setDone({ ticket: d.ticket, pending: d.pending }); window.dispatchEvent(new Event('gw-joined')); }
      else { setErr({ field: d.field, message: d.message || 'Something went wrong. Please try again.' }); cap.current = null; prepare(); }
    } catch { setErr({ message: 'Network error. Please check your connection and try again.' }); cap.current = null; prepare(); }
    setBusy(false);
  };
  const inv = (k: string) => (err?.field === k ? true : undefined);

  if (disabledText) return <button type="button" className={`gw-btn block${big ? '' : ' sm'}`} disabled>{disabledText}</button>;
  return (<>
    <button type="button" className={`gw-btn block${big ? '' : ' sm'}`} onClick={() => setOpen(true)} data-join>
      <span aria-hidden="true">🎁</span> JOIN GIVEAWAY
    </button>
    {open && (
      <div className="gw-modal" role="dialog" aria-modal="true" aria-labelledby="gw-mt" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) setOpen(false); }}>
        <div>
          <button type="button" className="gw-x" aria-label="Close" onClick={() => !busy && setOpen(false)}>×</button>
          {done ? (
            <div className="gw-ok">
              <div className="big" aria-hidden="true">🎉</div>
              <h2 id="gw-mt">You&apos;re officially entered! 🎉</h2>
              <p style={{ margin: 0, color: '#2B3A57', fontSize: 18 }}>Good luck!</p>
              <div className="gw-ticket"><small>YOUR TICKET</small><b>{done.ticket}</b></div>
              {done.pending
                ? <p className="gw-alert" style={{ background: '#E9F5FE', borderColor: '#0B8BD966', color: '#0369A1', marginTop: 16 }}>One last step: we sent you an email. <b>Confirm your email</b> to activate your ticket. Only confirmed entries take part in the draw.</p>
                : <p style={{ color: '#566684', fontSize: 14, marginTop: 14 }}>Every participant has an equal chance. Keep your ticket number. The winner will be announced on this page.</p>}
              <button type="button" className="gw-btn ghost block" style={{ marginTop: 10 }} onClick={() => setOpen(false)}>Close</button>
            </div>
          ) : (<>
            <h2 id="gw-mt">Join the giveaway</h2>
            <p style={{ margin: 0, color: '#566684', fontSize: 15 }}>{title} · Prize: <b style={{ color: '#0B8BD9' }}>{prize}</b></p>
            <form className="gw-f" onSubmit={submit} noValidate>
              <label>Full name<input ref={first} type="text" name="name" autoComplete="name" required maxLength={80} value={f.name} aria-invalid={inv('name')} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
              <label>Email address<input type="email" name="email" autoComplete="email" inputMode="email" required maxLength={254} value={f.email} aria-invalid={inv('email')} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
              <label>Telegram username<input type="text" name="telegram" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="@username" required maxLength={40} value={f.telegram} aria-invalid={inv('telegram')} onChange={(e) => setF({ ...f, telegram: e.target.value })} /></label>
              <div className="gw-hp" aria-hidden="true"><label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></label></div>
              <label className="chk"><input type="checkbox" checked={f.agree} aria-invalid={inv('agree')} onChange={(e) => setF({ ...f, agree: e.target.checked })} />
                <span>I agree to the <a href={rulesAnchor} target="_blank" rel="noreferrer" style={{ color: '#1E5EFF' }}>giveaway rules</a> and the <a href={rulesAnchor.replace('rules', 'privacy')} target="_blank" rel="noreferrer" style={{ color: '#1E5EFF' }}>privacy notice</a>.</span></label>
              <div ref={tsBox} />
              {err && <div className="gw-alert" role="alert">{err.message}</div>}
              <button className="gw-btn block" disabled={busy}>{busy ? <><span className="gw-spin" aria-hidden="true" /> Entering…</> : 'Enter giveaway'}</button>
              <div className="gw-sec-note"><svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" fill="none" stroke="currentColor" strokeWidth="2" /></svg>PROTECTED · ONE ENTRY PER PERSON · NO ACCOUNT NEEDED</div>
            </form>
          </>)}
        </div>
      </div>
    )}
  </>);
}
