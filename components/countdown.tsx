'use client';
import { useEffect, useState } from 'react';

/** Numërimi mbrapsht deri në fund të afatit 72-orësh. */
export default function Countdown({ deadline, compact = false }: { deadline: string; compact?: boolean }) {
  const end = new Date(deadline).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (now == null) return <span className="mono small">…</span>;
  const ms = end - now;
  if (ms <= 0) return <span className="b b-red">AFATI KALOI</span>;
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000);
  const txt = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return <span className={'b ' + (h < 12 ? 'b-gold' : 'b-green')} title="Koha e mbetur nga afati 72-orësh" style={{ fontVariantNumeric: 'tabular-nums' }}>{compact ? txt : `${txt} të mbetura`}</span>;
}
