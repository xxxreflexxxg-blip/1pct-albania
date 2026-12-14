'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

type P = { name: string; tg: string; ticket: string };
type W = P & { masked: string; prize: string; slot: number };
type Props = { backHref: string; title: string; prizes: { name: string; quantity: number }[]; totalValue: string; image: string | null; eligible: number; pool: P[]; winners: W[] };

const ROW = 112;          // lartësia e një rreshti në rrotullim (px)
const SPIN_MS = 12500;    // ~12.5 sekonda suspensë
const ease = (p: number) => 1 - Math.pow(1 - p, 3.6); // ngadalësim gradual deri në ndalim

/* ---------- tingujt (Web Audio, pa skedarë) ---------- */
function useSound() {
  const ctx = useRef<AudioContext | null>(null);
  const muted = useRef(false);
  const ensure = () => { if (!ctx.current) { const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; ctx.current = new C(); } if (ctx.current.state === 'suspended') ctx.current.resume(); return ctx.current; };
  const tone = (f: number, d: number, type: OscillatorType, vol: number, at = 0) => {
    if (muted.current) return;
    const c = ensure(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + d + 0.02);
  };
  return {
    muted,
    unlock: () => { try { ensure(); } catch {} },
    tick: (speed: number) => tone(900 + speed * 900, 0.035, 'square', 0.035),
    reveal: () => { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.9, 'triangle', 0.14, i * 0.11)); tone(1318.5, 1.6, 'sine', 0.08, 0.5); tone(130.8, 1.2, 'sawtooth', 0.04, 0); },
    whoosh: () => { [220, 330, 440].forEach((f, i) => tone(f, 0.25, 'sine', 0.05, i * 0.05)); },
  };
}

/* ---------- konfeti ---------- */
function confetti(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = (canvas.width = innerWidth * dpr), H = (canvas.height = innerHeight * dpr);
  const colors = ['#1E5EFF', '#1E5EFF', '#0B8BD9', '#5BC0F8', '#FFFFFF', '#10B981'];
  const parts = Array.from({ length: 320 }, (_, i) => {
    const fromLeft = i % 2 === 0, a = (fromLeft ? -60 : -120) * (Math.PI / 180) + (Math.random() - 0.5) * 0.9, v = (14 + Math.random() * 16) * dpr;
    return { x: fromLeft ? W * 0.08 : W * 0.92, y: H * 0.75, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3, w: (6 + Math.random() * 8) * dpr, h: (8 + Math.random() * 10) * dpr, col: colors[i % colors.length], life: 0 };
  });
  const burst = Array.from({ length: 140 }, (_, i) => { const a = (i / 140) * Math.PI * 2, v = (6 + Math.random() * 12) * dpr; return { x: W / 2, y: H * 0.42, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4 * dpr, r: 0, vr: (Math.random() - 0.5) * 0.3, w: 7 * dpr, h: 10 * dpr, col: colors[i % colors.length], life: 0 }; });
  const all = [...parts, ...burst];
  let raf = 0; const t0 = performance.now();
  const frame = (t: number) => {
    c.clearRect(0, 0, W, H);
    for (const p of all) {
      p.vy += 0.32 * dpr; p.vx *= 0.99; p.vy *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.col; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); c.restore();
    }
    if (t - t0 < 7000) raf = requestAnimationFrame(frame); else c.clearRect(0, 0, W, H);
  };
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); c.clearRect(0, 0, W, H); };
}

export function Stage(p: Props) {
  const N = p.winners.length;
  const [phase, setPhase] = useState<'ready' | 'spin' | 'reveal' | 'all'>('ready');
  const [k, setK] = useState(0); // cili fitues po zbulohet (radha: dhurata kryesore në fund)
  const [muted, setMuted] = useState(false);
  const [offset, setOffset] = useState(0);
  const [reel, setReel] = useState<P[]>([]);
  const [current, setCurrent] = useState<P | null>(null);
  const [blur, setBlur] = useState(0);
  const sound = useSound();
  const canvas = useRef<HTMLCanvasElement>(null);
  const raf = useRef(0);
  const stopConfetti = useRef<() => void>(() => {});

  useEffect(() => { sound.muted.current = muted; }, [muted, sound.muted]);
  useEffect(() => () => { cancelAnimationFrame(raf.current); stopConfetti.current(); }, []);

  const build = useCallback((w: W, L: number) => {
    // vargu i rrotullimit: emra të maskuar të rastësishëm, që përfundon te fituesi i ruajtur në server
    const src = p.pool.length ? p.pool : [{ name: '•••', tg: '@•••', ticket: '#••••••' }];
    const r: P[] = [];
    for (let i = 0; i < L; i++) r.push(src[Math.floor(Math.random() * src.length)]);
    r.push({ name: w.masked, tg: w.tg, ticket: w.ticket });
    for (let i = 0; i < 3; i++) r.push(src[Math.floor(Math.random() * src.length)]);
    return r;
  }, [p.pool]);

  const start = useCallback((idx: number) => {
    sound.unlock();
    if (idx === 0 && document.fullscreenElement == null && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    cancelAnimationFrame(raf.current);
    stopConfetti.current();
    const w = p.winners[idx];
    const last = idx === N - 1;
    const dur = last ? SPIN_MS : 7500;          // dhurata kryesore: suspensë më e gjatë
    const L = last ? 78 : 46;
    const r = build(w, L);
    setK(idx); setReel(r); setOffset(0); setPhase('spin'); sound.whoosh();
    const total = L * ROW;
    const t0 = performance.now();
    let lastIdx = -1;
    const step = (t: number) => {
      const pr = Math.min(1, (t - t0) / dur);
      const y = total * ease(pr);
      setOffset(y);
      const i = Math.round(y / ROW);
      const speed = 1 - pr;
      setBlur(Math.max(0, speed * 3.2 - 0.4));
      if (i !== lastIdx) { lastIdx = i; setCurrent(r[Math.min(i, r.length - 1)]); sound.tick(speed); }
      if (pr < 1) raf.current = requestAnimationFrame(step);
      else {
        setBlur(0);
        setTimeout(() => { setPhase('reveal'); sound.reveal(); if (canvas.current) stopConfetti.current = confetti(canvas.current); }, 650);
      }
    };
    raf.current = requestAnimationFrame(step);
  }, [build, sound, p.winners, N]);

  const next = useCallback(() => { if (k + 1 < N) start(k + 1); else { stopConfetti.current(); setPhase('all'); } }, [k, N, start]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') { if (phase === 'ready') { e.preventDefault(); start(0); } else if (phase === 'reveal') { e.preventDefault(); next(); } }
      if (e.key.toLowerCase() === 'm') setMuted((m) => !m);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [phase, start, next]);

  const fs = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen?.().catch(() => {}); };
  const w = p.winners[k];

  return (
    <div className="lv">
      <style>{CSS}</style>
      <canvas ref={canvas} className="lv-confetti" aria-hidden="true" />
      <div className="lv-glow" aria-hidden="true" />
      <header className="lv-top">
        <div className="lv-brand"><span className="lv-logo">1%</span><div><b><img src="/img/logo-word-navy.svg" alt="ONEPERCENT" style={{ height: 14, width: 'auto', display: 'block', marginBottom: 6 }} /></b><small>LIVE GIVEAWAY DRAW</small></div></div>
        <div className="lv-title">{p.title}</div>
        <div className="lv-ctl">
          <button type="button" onClick={() => setMuted((m) => !m)} aria-pressed={muted} title="Sound (M)">{muted ? '🔇' : '🔊'}</button>
          <button type="button" onClick={fs} title="Fullscreen">⛶</button>
          <a href={p.backHref} title="Back to admin">✕</a>
        </div>
      </header>

      <main className="lv-main">
        <section className="lv-prize">
          <div className="lv-img">{p.image ? <img src={p.image} alt="" /> : <span>🎁</span>}</div>
          {phase === 'spin' || phase === 'reveal' ? (<>
            <div className="lv-k">NOW DRAWING · PRIZE {k + 1} OF {N}</div>
            <div className="lv-pn">{w.prize}</div>
          </>) : (<>
            <div className="lv-k">{N > 1 ? `${N} WINNERS · PRIZES` : 'PRIZE'}</div>
            <ul className="lv-plist">{p.prizes.map((x, i) => <li key={i}>{x.quantity > 1 && <b>{x.quantity}×</b>} {x.name}</li>)}</ul>
            {p.totalValue && <div className="lv-pv">{p.totalValue}</div>}
          </>)}
          <div className="lv-elig"><b>{p.eligible.toLocaleString('en')}</b> eligible participants</div>
        </section>
        <div className="lv-mprize">{phase === 'spin' || phase === 'reveal' ? <><small>PRIZE {k + 1} OF {N}</small><b>{w.prize}</b></> : <><small>{N > 1 ? `${N} WINNERS · ${p.eligible} PARTICIPANTS` : `${p.eligible} PARTICIPANTS`}</small><b>{p.prizes.map((x) => (x.quantity > 1 ? `${x.quantity}× ${x.name}` : x.name)).join(' · ')}</b></>}</div>

        <section className="lv-reel-wrap">
          {phase === 'ready' ? (
            <div className="lv-ready">
              <div className="lv-dice" aria-hidden="true">🎲</div>
              <h1>Ready for the draw</h1>
              <p>{p.eligible.toLocaleString('en')} tickets · {N > 1 ? `${N} random winners` : 'one random winner'}</p>
              <button type="button" className="lv-go" onClick={() => start(0)} data-start>START DRAW</button>
              <small>Space / Enter to start · M to mute</small>
            </div>
          ) : phase === 'all' ? (
            <div className="lv-all" data-all>
              <h1>🏆 Congratulations to all winners!</h1>
              <div className="lv-board">{[...p.winners].reverse().map((x) => <div key={x.slot} className="lv-bw"><span className="pz">{x.prize}</span><b>{x.name}</b><span className="tg">{x.tg}</span><span className="tk">{x.ticket}</span></div>)}</div>
              <div className="lv-actions"><button type="button" onClick={() => start(0)} data-replay>↻ Replay</button><a href={p.backHref}>Back to admin</a></div>
            </div>
          ) : (
            <div className="lv-reel" aria-live="off">
              <div className="lv-window" aria-hidden="true" />
              <div className="lv-strip" style={{ transform: `translateY(${-offset}px)`, filter: blur ? `blur(${blur.toFixed(2)}px)` : undefined }}>
                {reel.map((r, i) => <div key={i} className="lv-row"><span className="n">{r.name}</span><span className="tg">{r.tg}</span><span className="tk">{r.ticket}</span></div>)}
              </div>
              <div className="lv-fade top" /><div className="lv-fade bot" />
              {phase === 'spin' && current && <div className="lv-now">{current.ticket}</div>}
            </div>
          )}
        </section>
      </main>

      {phase === 'reveal' && (
        <div className="lv-reveal" role="dialog" aria-label="Winner">
          <div className="lv-card">
            {N > 1 && <div className="lv-step">PRIZE {k + 1} OF {N}</div>}
            <div className="lv-trophy" aria-hidden="true">🏆</div>
            <div className="lv-cg">CONGRATULATIONS!</div>
            <div className="lv-wn">{w.name}</div>
            <div className="lv-wtg">{w.tg}</div>
            <div className="lv-wtk">TICKET {w.ticket}</div>
            <div className="lv-won">YOU WON {w.prize.toUpperCase()}!</div>
            <div className="lv-actions">
              {k + 1 < N ? <button type="button" className="lv-next" onClick={next} data-next>Next prize ▶</button>
                : N > 1 ? <button type="button" className="lv-next" onClick={next} data-next>Show all winners ▶</button> : null}
              <button type="button" onClick={() => start(0)} data-replay>↻ Replay</button>
              <a href={p.backHref}>Back to admin</a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const CSS = `
.lv{position:fixed;inset:0;overflow:hidden;background:#FFFFFF;color:#0A1F44;font-family:Inter,system-ui,sans-serif;display:flex;flex-direction:column}
.lv-glow{position:absolute;inset:0;pointer-events:none;background:radial-gradient(900px 500px at 70% 50%,#1E5EFF26,transparent 70%),radial-gradient(700px 420px at 20% 60%,#0B8BD91C,transparent 70%);animation:lvPulse 6s ease-in-out infinite}
@keyframes lvPulse{50%{opacity:.6}}
.lv-confetti{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:60}
.lv-top{position:relative;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:22px 32px}
.lv-brand{display:flex;align-items:center;gap:12px}.lv-brand b{display:block;font:700 16px Sora,sans-serif;letter-spacing:5px}.lv-brand small{font:600 10px 'JetBrains Mono',monospace;letter-spacing:2.5px;color:#566684}
.lv-logo{background:url(/img/logo-mark-white.svg) center/70% auto no-repeat,linear-gradient(145deg,#3D7BFF,#1239B8)!important;color:transparent;font-size:0!important;position:relative;display:inline-flex;align-items:center;justify-content:center;width:50px;height:50px;border-radius:15px;background:linear-gradient(145deg,#3D7BFF,#1239B8);box-shadow:inset 0 1px 0 #8FB2FF,0 10px 30px -10px #1E5EFF;font:800 19px Sora,sans-serif}
.lv-logo::after{display:none}
.lv-title{font:700 clamp(16px,2vw,24px) Sora,sans-serif;letter-spacing:-.01em;text-align:center;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lv-ctl{display:flex;gap:8px}.lv-ctl button,.lv-ctl a{width:44px;height:44px;border-radius:99px;border:1px solid #DCE5F3;background:#FFFFFFCC;color:#0A1F44;font-size:18px;display:grid;place-items:center;cursor:pointer;text-decoration:none}
.lv-ctl button:hover,.lv-ctl a:hover{border-color:#1E5EFF}
.lv-main{position:relative;z-index:2;flex:1;display:grid;grid-template-columns:minmax(260px,.8fr) minmax(0,1.4fr);gap:40px;align-items:center;padding:10px 48px 40px;min-height:0}
@media (max-width:900px){.lv-main{grid-template-columns:1fr;grid-template-rows:auto 1fr;padding:6px 14px 18px;gap:12px}.lv-prize{display:none!important}}
.lv-prize{display:grid;gap:10px;justify-items:start}
.lv-img{width:100%;aspect-ratio:16/10;border-radius:28px;overflow:hidden;border:1px solid #C5D3EA;background:radial-gradient(circle at 30% 30%,#1E5EFF44,transparent 60%),#F6F9FE;display:grid;place-items:center;font-size:90px;box-shadow:0 40px 90px -40px #0B8BD966}
.lv-img img{width:100%;height:100%;object-fit:cover}
.lv-k{margin-top:10px;font:700 12px 'JetBrains Mono',monospace;letter-spacing:3px;color:#566684}
.lv-pn{font:800 clamp(26px,3vw,40px)/1.1 Sora,sans-serif;letter-spacing:-.02em}
.lv-pv{font:700 20px 'JetBrains Mono',monospace;color:#0B8BD9}
.lv-elig{margin-top:8px;padding:10px 16px;border-radius:99px;border:1px solid #DCE5F3;background:#FFFFFF;font-size:15px;color:#2B3A57}.lv-elig b{color:#0A1F44;font-family:'JetBrains Mono',monospace}
.lv-reel-wrap{position:relative;height:min(620px,72vh);display:grid;place-items:center}
.lv-ready{text-align:center;display:grid;gap:14px;justify-items:center}
.lv-dice{font-size:96px;animation:lvDice 2.4s ease-in-out infinite}
@keyframes lvDice{0%,100%{transform:rotate(-8deg) translateY(0)}50%{transform:rotate(8deg) translateY(-12px)}}
.lv-ready h1{font:800 clamp(32px,4.5vw,60px) Sora,sans-serif;letter-spacing:-.03em;margin:0}
.lv-ready p{margin:0;color:#566684;font-size:20px}
.lv-ready small{color:#7887A0;font:600 12px 'JetBrains Mono',monospace;letter-spacing:1px}
.lv-go{margin-top:10px;min-height:84px;padding:0 64px;border:0;border-radius:99px;cursor:pointer;font:800 28px Sora,sans-serif;letter-spacing:.06em;color:#FFFFFF;background:linear-gradient(135deg,#5BC0F8,#0B8BD9 45%,#0369A1);box-shadow:0 30px 80px -20px #0B8BD9AA,inset 0 1px 0 #E0F2FE;animation:lvBreath 2.2s ease-in-out infinite}
@keyframes lvBreath{50%{transform:scale(1.04);box-shadow:0 30px 100px -10px #0B8BD9CC,inset 0 1px 0 #E0F2FE}}
.lv-reel{position:relative;width:100%;max-width:820px;height:100%;overflow:hidden;border-radius:36px;border:1px solid #DCE5F3;background:linear-gradient(180deg,#F6F9FE,#FFFFFF 50%,#F6F9FE)}
.lv-strip{position:absolute;left:0;right:0;top:calc(50% - ${ROW / 2}px);will-change:transform}
.lv-row{height:${ROW}px;display:grid;grid-template-columns:1fr auto auto;align-items:center;gap:24px;padding:0 44px;border-bottom:1px solid #EEF3FC}
.lv-row .n{font:700 clamp(24px,2.6vw,36px) Sora,sans-serif;letter-spacing:-.01em}
.lv-row .tg{font:600 clamp(14px,1.4vw,19px) 'JetBrains Mono',monospace;color:#566684}
.lv-row .tk{font:800 clamp(20px,2.2vw,30px) 'JetBrains Mono',monospace;color:#0B8BD9;font-variant-numeric:tabular-nums}
.lv-window{position:absolute;left:14px;right:14px;top:calc(50% - ${ROW / 2 + 4}px);height:${ROW + 8}px;border-radius:24px;border:2px solid #0B8BD9;box-shadow:0 0 0 6px #0B8BD918,0 0 60px -6px #0B8BD9AA,inset 0 0 40px -10px #0B8BD966;z-index:3;pointer-events:none;animation:lvWin 1.2s ease-in-out infinite}
@keyframes lvWin{50%{box-shadow:0 0 0 10px #0B8BD912,0 0 90px 0 #0B8BD9AA,inset 0 0 50px -10px #0B8BD988}}
.lv-fade{position:absolute;left:0;right:0;height:34%;z-index:2;pointer-events:none}.lv-fade.top{top:0;background:linear-gradient(#F6F9FE,transparent)}.lv-fade.bot{bottom:0;background:linear-gradient(transparent,#F6F9FE)}
.lv-now{position:absolute;bottom:18px;left:50%;transform:translateX(-50%);z-index:4;font:700 13px 'JetBrains Mono',monospace;letter-spacing:3px;color:#7887A0}
.lv-reveal{position:absolute;inset:0;z-index:50;display:grid;place-items:center;padding:20px;background:radial-gradient(circle at 50% 45%,#0B8BD933,#000000D9 60%);animation:lvIn .5s ease both}
@keyframes lvIn{from{opacity:0}}
.lv-card{position:relative;text-align:center;width:min(760px,100%);padding:44px 36px 34px;border-radius:40px;background:linear-gradient(160deg,#E9F5FE,#FFFFFF 55%);border:2px solid #0B8BD9;box-shadow:0 0 0 10px #0B8BD914,0 0 140px -10px #0B8BD9AA,0 60px 120px -40px #000;animation:lvPop .9s cubic-bezier(.2,1.2,.3,1) both}
.lv-card::before{content:"";position:absolute;inset:-2px;border-radius:40px;background:conic-gradient(from 0deg,transparent,#5BC0F888,transparent 30%);animation:lvSpin 4s linear infinite;z-index:-1;filter:blur(18px)}
@keyframes lvSpin{to{transform:rotate(360deg)}}
@keyframes lvPop{0%{opacity:0;transform:scale(.6) translateY(40px)}100%{opacity:1;transform:none}}
.lv-trophy{font-size:84px;line-height:1;animation:lvBounce 1.6s ease-in-out infinite}
@keyframes lvBounce{50%{transform:translateY(-10px) scale(1.05)}}
.lv-cg{margin-top:10px;font:800 clamp(22px,3vw,34px) Sora,sans-serif;letter-spacing:.12em;background:linear-gradient(90deg,#5BC0F8,#0B8BD9,#E0F2FE,#0B8BD9);-webkit-background-clip:text;background-clip:text;color:transparent}
.lv-wn{margin-top:14px;font:800 clamp(52px,8vw,104px)/1 Sora,sans-serif;letter-spacing:-.04em}
.lv-wtg{margin-top:12px;font:600 clamp(18px,2.2vw,26px) 'JetBrains Mono',monospace;color:#2B3A57}
.lv-wtk{display:inline-block;margin-top:18px;padding:10px 22px;border-radius:99px;background:linear-gradient(135deg,#0B8BD9,#0369A1);color:#FFFFFF;font:800 clamp(18px,2.2vw,26px) 'JetBrains Mono',monospace;letter-spacing:2px}
.lv-won{margin-top:22px;font:800 clamp(20px,2.6vw,32px) Sora,sans-serif;letter-spacing:.02em;color:#1E5EFF}
.lv-actions{margin-top:26px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.lv-actions button,.lv-actions a{min-height:46px;padding:0 22px;border-radius:99px;border:1px solid #C5D3EA;background:#FFFFFF;color:#0A1F44;font:600 15px Inter,sans-serif;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}
.lv-actions button:hover,.lv-actions a:hover{border-color:#0B8BD9}
.lv-actions .lv-next{background:linear-gradient(135deg,#5BC0F8,#0B8BD9);color:#FFFFFF;border:0;font-weight:800}
.lv-step{font:700 12px 'JetBrains Mono',monospace;letter-spacing:3px;color:#566684;margin-bottom:6px}
.lv-plist{list-style:none;margin:4px 0 0;padding:0;display:grid;gap:6px}.lv-plist li{font:700 clamp(18px,2vw,26px)/1.2 Sora,sans-serif}.lv-plist b{color:#0B8BD9;font-family:'JetBrains Mono',monospace}
.lv-all{width:100%;max-width:860px;text-align:center;display:grid;gap:18px;max-height:100%;overflow:auto;padding:6px}
.lv-all h1{font:800 clamp(26px,3.4vw,44px) Sora,sans-serif;letter-spacing:-.02em;margin:0;background:linear-gradient(90deg,#5BC0F8,#0B8BD9);-webkit-background-clip:text;background-clip:text;color:transparent}
.lv-board{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(250px,1fr))}
.lv-bw{display:grid;gap:2px;justify-items:start;text-align:left;padding:16px 18px;border-radius:20px;background:linear-gradient(160deg,#E9F5FE,#FFFFFF);border:1px solid #0B8BD966;animation:lvPop .6s both}
.lv-bw .pz{font:700 12px 'JetBrains Mono',monospace;letter-spacing:1.5px;color:#0B8BD9;text-transform:uppercase}.lv-bw b{font:800 24px Sora,sans-serif}.lv-bw .tg{font:600 14px 'JetBrains Mono',monospace;color:#2B3A57}.lv-bw .tk{font:700 13px 'JetBrains Mono',monospace;color:#566684}
.lv-mprize{display:none}
@media (max-width:900px){
  .lv-mprize{display:grid;gap:4px;text-align:center;padding:12px 14px;border-radius:18px;border:1px solid #C5D3EA;background:#FFFFFFCC}
  .lv-mprize small{font:700 10.5px 'JetBrains Mono',monospace;letter-spacing:2px;color:#566684}
  .lv-mprize b{font:800 18px/1.25 Sora,sans-serif;color:#5BC0F8}
  .lv-top{padding:14px 14px 8px;flex-wrap:wrap;gap:8px}
  .lv-brand small{display:none}.lv-brand b{font-size:13px;letter-spacing:3px}
  .lv-logo{width:40px;height:40px;border-radius:12px;font-size:15px}
  .lv-title{order:3;flex-basis:100%;white-space:normal;font-size:17px;text-align:left}
  .lv-ctl button,.lv-ctl a{width:42px;height:42px;font-size:16px}
  .lv-reel-wrap{height:auto;min-height:0}
  .lv-reel{height:min(470px,58vh);border-radius:26px}
  .lv-row{grid-template-columns:1fr auto;grid-template-rows:auto auto;gap:2px 12px;padding:0 20px;align-content:center}
  .lv-row .n{font-size:24px}.lv-row .tg{grid-row:2;font-size:13px}.lv-row .tk{grid-row:1 / span 2;grid-column:2;font-size:19px}
  .lv-window{left:8px;right:8px;border-radius:18px}
  .lv-ready{gap:10px;padding:10px 0}.lv-dice{font-size:70px}.lv-ready h1{font-size:30px}.lv-ready p{font-size:16px}
  .lv-go{min-height:66px;padding:0 36px;font-size:22px;width:100%;max-width:340px}
  .lv-ready small{display:none}
  .lv-reveal{padding:12px}
  .lv-card{width:100%;max-width:100%;padding:26px 16px 20px;border-radius:28px;overflow:hidden}
  .lv-cg{font-size:clamp(17px,5.6vw,24px);letter-spacing:.06em}
  .lv-wtg{font-size:15px;overflow-wrap:anywhere}
  .lv-wtk{font-size:clamp(14px,4.6vw,20px);padding:8px 16px;letter-spacing:1px}
  .lv-won{font-size:clamp(17px,5.4vw,24px);overflow-wrap:anywhere}
  .lv-step{font-size:10.5px;letter-spacing:2px}
  .lv-trophy{font-size:60px}.lv-wn{font-size:clamp(40px,13vw,64px)}
  .lv-actions{gap:8px}.lv-actions button,.lv-actions a{min-height:48px;padding:0 18px}
  .lv-actions .lv-next{flex-basis:100%;justify-content:center}
  .lv-actions button,.lv-actions a{max-width:100%}
  .lv-all{padding:0}.lv-all h1{font-size:24px}.lv-board{grid-template-columns:1fr}
}
@media (max-width:900px) and (max-height:760px){
  .lv-reveal{place-items:start center;overflow-y:auto}
  .lv-card{padding:20px 14px 16px;margin:auto 0}
  .lv-trophy{font-size:44px}.lv-cg{margin-top:4px}.lv-wn{margin-top:8px;font-size:clamp(36px,11vw,52px)}
  .lv-wtg{margin-top:6px}.lv-wtk{margin-top:10px}.lv-won{margin-top:12px}.lv-actions{margin-top:16px}
  .lv-actions button,.lv-actions a{min-height:44px}
  .lv-reel{height:min(400px,52vh)}
}
@media (max-height:500px){
  .lv-reveal{place-items:center;overflow-y:auto;padding:10px}
  .lv-card{padding:14px 18px 14px;max-width:640px}
  .lv-trophy{display:none}.lv-step{margin-bottom:2px}
  .lv-cg{font-size:18px;margin-top:0}.lv-wn{font-size:40px;margin-top:4px}.lv-wtg{font-size:14px;margin-top:4px}
  .lv-wtk{font-size:15px;margin-top:8px;padding:6px 14px}.lv-won{font-size:18px;margin-top:8px}
  .lv-actions{margin-top:12px}.lv-actions .lv-next{flex-basis:auto}.lv-actions button,.lv-actions a{min-height:42px}
  .lv-top{padding:8px 14px 4px}.lv-title{display:none}
  .lv-main{grid-template-rows:auto 1fr;gap:8px}
  .lv-mprize{padding:6px 12px}.lv-mprize b{font-size:15px}
  .lv-reel{height:calc(100vh - 150px)}
  .lv-ready{gap:6px}.lv-dice{font-size:40px}.lv-ready h1{font-size:24px}.lv-go{min-height:54px;font-size:19px}
}
`;
