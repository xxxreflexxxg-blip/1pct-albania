'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

type P = { name: string; tg: string; ticket: string };
type Props = { backHref: string; title: string; prize: string; prizeValue: string; image: string | null; eligible: number; round: number; pool: P[]; winner: P & { masked: string } };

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
  const colors = ['#FF4A53', '#D9262F', '#E9B949', '#F6D77A', '#FFFFFF', '#2FD3A0'];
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
  return () => cancelAnimationFrame(raf);
}

export function Stage(p: Props) {
  const [phase, setPhase] = useState<'ready' | 'spin' | 'reveal'>('ready');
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

  const build = useCallback(() => {
    // vargu i rrotullimit: emra të maskuar të rastësishëm, që përfundon te fituesi i ruajtur në server
    const src = p.pool.length ? p.pool : [{ name: '•••', tg: '@•••', ticket: '#••••••' }];
    const L = 78;
    const r: P[] = [];
    for (let i = 0; i < L; i++) r.push(src[Math.floor(Math.random() * src.length)]);
    r.push({ name: p.winner.masked, tg: p.winner.tg, ticket: p.winner.ticket });
    for (let i = 0; i < 3; i++) r.push(src[Math.floor(Math.random() * src.length)]);
    return { r, target: L };
  }, [p.pool, p.winner]);

  const start = useCallback(() => {
    sound.unlock();
    if (document.fullscreenElement == null && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    stopConfetti.current();
    const { r, target } = build();
    setReel(r); setOffset(0); setPhase('spin'); sound.whoosh();
    const total = target * ROW;
    const t0 = performance.now();
    let lastIdx = -1;
    const step = (t: number) => {
      const pr = Math.min(1, (t - t0) / SPIN_MS);
      const y = total * ease(pr);
      setOffset(y);
      const idx = Math.round(y / ROW);
      const speed = 1 - pr;
      setBlur(Math.max(0, speed * 3.2 - 0.4));
      if (idx !== lastIdx) { lastIdx = idx; setCurrent(r[Math.min(idx, r.length - 1)]); sound.tick(speed); }
      if (pr < 1) raf.current = requestAnimationFrame(step);
      else {
        setBlur(0);
        setTimeout(() => { setPhase('reveal'); sound.reveal(); if (canvas.current) stopConfetti.current = confetti(canvas.current); }, 650);
      }
    };
    raf.current = requestAnimationFrame(step);
  }, [build, sound]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.key === ' ' || e.key === 'Enter') && phase === 'ready') { e.preventDefault(); start(); } if (e.key.toLowerCase() === 'm') setMuted((m) => !m); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [phase, start]);

  const fs = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen?.().catch(() => {}); };

  return (
    <div className="lv">
      <style>{CSS}</style>
      <canvas ref={canvas} className="lv-confetti" aria-hidden="true" />
      <div className="lv-glow" aria-hidden="true" />
      <header className="lv-top">
        <div className="lv-brand"><span className="lv-logo">1%</span><div><b>ALBANIA</b><small>LIVE GIVEAWAY DRAW</small></div></div>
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
          <div className="lv-k">PRIZE</div>
          <div className="lv-pn">{p.prize}</div>
          {p.prizeValue && <div className="lv-pv">{p.prizeValue}</div>}
          <div className="lv-elig"><b>{p.eligible.toLocaleString('en')}</b> eligible participants{p.round > 1 ? ` · redraw #${p.round}` : ''}</div>
        </section>

        <section className="lv-reel-wrap">
          {phase === 'ready' ? (
            <div className="lv-ready">
              <div className="lv-dice" aria-hidden="true">🎲</div>
              <h1>Ready for the draw</h1>
              <p>{p.eligible.toLocaleString('en')} tickets · one random winner</p>
              <button type="button" className="lv-go" onClick={start} data-start>START DRAW</button>
              <small>Space / Enter to start · M to mute</small>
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
            <div className="lv-trophy" aria-hidden="true">🏆</div>
            <div className="lv-cg">CONGRATULATIONS!</div>
            <div className="lv-wn">{p.winner.name}</div>
            <div className="lv-wtg">{p.winner.tg}</div>
            <div className="lv-wtk">TICKET {p.winner.ticket}</div>
            <div className="lv-won">YOU WON {p.prize.toUpperCase()}!</div>
            <div className="lv-actions">
              <button type="button" onClick={start} data-replay>↻ Replay</button>
              <a href={p.backHref}>Back to admin</a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const CSS = `
.lv{position:fixed;inset:0;overflow:hidden;background:#030407;color:#F4F3F0;font-family:Inter,system-ui,sans-serif;display:flex;flex-direction:column}
.lv-glow{position:absolute;inset:0;pointer-events:none;background:radial-gradient(900px 500px at 70% 50%,#D9262F26,transparent 70%),radial-gradient(700px 420px at 20% 60%,#E9B9491C,transparent 70%);animation:lvPulse 6s ease-in-out infinite}
@keyframes lvPulse{50%{opacity:.6}}
.lv-confetti{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:60}
.lv-top{position:relative;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:22px 32px}
.lv-brand{display:flex;align-items:center;gap:12px}.lv-brand b{display:block;font:700 16px Sora,sans-serif;letter-spacing:5px}.lv-brand small{font:600 10px 'JetBrains Mono',monospace;letter-spacing:2.5px;color:#8E97A3}
.lv-logo{position:relative;display:inline-flex;align-items:center;justify-content:center;width:50px;height:50px;border-radius:15px;background:linear-gradient(145deg,#F0434C,#B3161F);box-shadow:inset 0 1px 0 #FF9AA0,0 10px 30px -10px #D9262F;font:800 19px Sora,sans-serif}
.lv-logo::after{content:"";position:absolute;top:8px;right:8px;width:6px;height:6px;border-radius:9px;background:#E9B949}
.lv-title{font:700 clamp(16px,2vw,24px) Sora,sans-serif;letter-spacing:-.01em;text-align:center;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lv-ctl{display:flex;gap:8px}.lv-ctl button,.lv-ctl a{width:44px;height:44px;border-radius:99px;border:1px solid #232B37;background:#0B0F15CC;color:#F4F3F0;font-size:18px;display:grid;place-items:center;cursor:pointer;text-decoration:none}
.lv-ctl button:hover,.lv-ctl a:hover{border-color:#FF4A53}
.lv-main{position:relative;z-index:2;flex:1;display:grid;grid-template-columns:minmax(260px,.8fr) minmax(0,1.4fr);gap:40px;align-items:center;padding:10px 48px 40px;min-height:0}
@media (max-width:900px){.lv-main{grid-template-columns:1fr;padding:10px 16px 24px;gap:16px}.lv-prize{display:none!important}}
.lv-prize{display:grid;gap:10px;justify-items:start}
.lv-img{width:100%;aspect-ratio:16/10;border-radius:28px;overflow:hidden;border:1px solid #2A323E;background:radial-gradient(circle at 30% 30%,#D9262F44,transparent 60%),#0A0D13;display:grid;place-items:center;font-size:90px;box-shadow:0 40px 90px -40px #E9B94966}
.lv-img img{width:100%;height:100%;object-fit:cover}
.lv-k{margin-top:10px;font:700 12px 'JetBrains Mono',monospace;letter-spacing:3px;color:#8E97A3}
.lv-pn{font:800 clamp(26px,3vw,40px)/1.1 Sora,sans-serif;letter-spacing:-.02em}
.lv-pv{font:700 20px 'JetBrains Mono',monospace;color:#E9B949}
.lv-elig{margin-top:8px;padding:10px 16px;border-radius:99px;border:1px solid #232B37;background:#0B0F15;font-size:15px;color:#C6CBD2}.lv-elig b{color:#fff;font-family:'JetBrains Mono',monospace}
.lv-reel-wrap{position:relative;height:min(620px,72vh);display:grid;place-items:center}
.lv-ready{text-align:center;display:grid;gap:14px;justify-items:center}
.lv-dice{font-size:96px;animation:lvDice 2.4s ease-in-out infinite}
@keyframes lvDice{0%,100%{transform:rotate(-8deg) translateY(0)}50%{transform:rotate(8deg) translateY(-12px)}}
.lv-ready h1{font:800 clamp(32px,4.5vw,60px) Sora,sans-serif;letter-spacing:-.03em;margin:0}
.lv-ready p{margin:0;color:#9AA3AE;font-size:20px}
.lv-ready small{color:#6F7883;font:600 12px 'JetBrains Mono',monospace;letter-spacing:1px}
.lv-go{margin-top:10px;min-height:84px;padding:0 64px;border:0;border-radius:99px;cursor:pointer;font:800 28px Sora,sans-serif;letter-spacing:.06em;color:#1A1204;background:linear-gradient(135deg,#F6D77A,#E9B949 45%,#B98A1F);box-shadow:0 30px 80px -20px #E9B949AA,inset 0 1px 0 #FFF3C4;animation:lvBreath 2.2s ease-in-out infinite}
@keyframes lvBreath{50%{transform:scale(1.04);box-shadow:0 30px 100px -10px #E9B949CC,inset 0 1px 0 #FFF3C4}}
.lv-reel{position:relative;width:100%;max-width:820px;height:100%;overflow:hidden;border-radius:36px;border:1px solid #1E2631;background:linear-gradient(180deg,#07090D,#0B0F15 50%,#07090D)}
.lv-strip{position:absolute;left:0;right:0;top:calc(50% - ${ROW / 2}px);will-change:transform}
.lv-row{height:${ROW}px;display:grid;grid-template-columns:1fr auto auto;align-items:center;gap:24px;padding:0 44px;border-bottom:1px solid #10151C}
.lv-row .n{font:700 clamp(24px,2.6vw,36px) Sora,sans-serif;letter-spacing:-.01em}
.lv-row .tg{font:600 clamp(14px,1.4vw,19px) 'JetBrains Mono',monospace;color:#8E97A3}
.lv-row .tk{font:800 clamp(20px,2.2vw,30px) 'JetBrains Mono',monospace;color:#E9B949;font-variant-numeric:tabular-nums}
.lv-window{position:absolute;left:14px;right:14px;top:calc(50% - ${ROW / 2 + 4}px);height:${ROW + 8}px;border-radius:24px;border:2px solid #E9B949;box-shadow:0 0 0 6px #E9B94918,0 0 60px -6px #E9B949AA,inset 0 0 40px -10px #E9B94966;z-index:3;pointer-events:none;animation:lvWin 1.2s ease-in-out infinite}
@keyframes lvWin{50%{box-shadow:0 0 0 10px #E9B94912,0 0 90px 0 #E9B949AA,inset 0 0 50px -10px #E9B94988}}
.lv-fade{position:absolute;left:0;right:0;height:34%;z-index:2;pointer-events:none}.lv-fade.top{top:0;background:linear-gradient(#07090D,transparent)}.lv-fade.bot{bottom:0;background:linear-gradient(transparent,#07090D)}
.lv-now{position:absolute;bottom:18px;left:50%;transform:translateX(-50%);z-index:4;font:700 13px 'JetBrains Mono',monospace;letter-spacing:3px;color:#6F7883}
.lv-reveal{position:absolute;inset:0;z-index:50;display:grid;place-items:center;padding:20px;background:radial-gradient(circle at 50% 45%,#E9B94933,#000000D9 60%);animation:lvIn .5s ease both}
@keyframes lvIn{from{opacity:0}}
.lv-card{position:relative;text-align:center;width:min(760px,100%);padding:44px 36px 34px;border-radius:40px;background:linear-gradient(160deg,#1A1406,#0B0F15 55%);border:2px solid #E9B949;box-shadow:0 0 0 10px #E9B94914,0 0 140px -10px #E9B949AA,0 60px 120px -40px #000;animation:lvPop .9s cubic-bezier(.2,1.2,.3,1) both}
.lv-card::before{content:"";position:absolute;inset:-2px;border-radius:40px;background:conic-gradient(from 0deg,transparent,#F6D77A88,transparent 30%);animation:lvSpin 4s linear infinite;z-index:-1;filter:blur(18px)}
@keyframes lvSpin{to{transform:rotate(360deg)}}
@keyframes lvPop{0%{opacity:0;transform:scale(.6) translateY(40px)}100%{opacity:1;transform:none}}
.lv-trophy{font-size:84px;line-height:1;animation:lvBounce 1.6s ease-in-out infinite}
@keyframes lvBounce{50%{transform:translateY(-10px) scale(1.05)}}
.lv-cg{margin-top:10px;font:800 clamp(22px,3vw,34px) Sora,sans-serif;letter-spacing:.12em;background:linear-gradient(90deg,#F6D77A,#E9B949,#FFF3C4,#E9B949);-webkit-background-clip:text;background-clip:text;color:transparent}
.lv-wn{margin-top:14px;font:800 clamp(52px,8vw,104px)/1 Sora,sans-serif;letter-spacing:-.04em}
.lv-wtg{margin-top:12px;font:600 clamp(18px,2.2vw,26px) 'JetBrains Mono',monospace;color:#C6CBD2}
.lv-wtk{display:inline-block;margin-top:18px;padding:10px 22px;border-radius:99px;background:linear-gradient(135deg,#E9B949,#B98A1F);color:#1A1204;font:800 clamp(18px,2.2vw,26px) 'JetBrains Mono',monospace;letter-spacing:2px}
.lv-won{margin-top:22px;font:800 clamp(20px,2.6vw,32px) Sora,sans-serif;letter-spacing:.02em;color:#FF4A53}
.lv-actions{margin-top:26px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.lv-actions button,.lv-actions a{min-height:46px;padding:0 22px;border-radius:99px;border:1px solid #2A323E;background:#0B0F15;color:#F4F3F0;font:600 15px Inter,sans-serif;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}
.lv-actions button:hover,.lv-actions a:hover{border-color:#E9B949}
`;
