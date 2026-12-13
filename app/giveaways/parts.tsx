import { money, phaseOf, type Giveaway, type Prize, type PublicWinner } from '@/lib/giveaways';

export function Badge({ g }: { g: Pick<Giveaway, 'status' | 'starts_at' | 'ends_at'> }) {
  const ph = phaseOf(g);
  if (ph === 'OPEN') return <span className="gw-badge on"><i />GIVEAWAY ACTIVE</span>;
  if (ph === 'UPCOMING') return <span className="gw-badge wait">STARTING SOON</span>;
  if (ph === 'PAUSED') return <span className="gw-badge wait">REGISTRATION PAUSED</span>;
  if (ph === 'CLOSED') return <span className="gw-badge wait">DRAW COMING SOON</span>;
  return <span className="gw-badge done"><i />COMPLETED</span>;
}
export function joinBlock(g: Giveaway) {
  const ph = phaseOf(g);
  return ph === 'OPEN' ? null : ph === 'UPCOMING' ? 'Opens soon' : ph === 'PAUSED' ? 'Registration paused' : 'Registrations closed';
}

export function PrizeChips({ prizes }: { prizes: Prize[] }) {
  return <ul className="gw-prizes" aria-label="Prizes">{prizes.map((p) => <li key={p.id}>🏆 {p.quantity > 1 && <b>{p.quantity}×</b>}{p.name}</li>)}</ul>;
}
export function PrizeList({ prizes, currency = 'EUR' }: { prizes: Prize[]; currency?: string }) {
  return <div className="gw-prize-list">{prizes.map((p, i) => (
    <div key={p.id} className="gw-prize"><span className="ic" aria-hidden="true">{i === 0 ? '🏆' : '🎁'}</span>
      <div><div className="v">{p.name}</div>{p.value_cents ? <div className="gw-value">Value {money(p.value_cents, currency)}{p.quantity > 1 ? ' each' : ''}</div> : null}</div>
      <span className="qty">×{p.quantity}</span></div>
  ))}</div>;
}
export function WinnerList({ winners, dated = false }: { winners: PublicWinner[]; dated?: boolean }) {
  return <div className="gw-winners">{winners.map((w) => (
    <div key={w.slot} className="gw-win"><span className="t" aria-hidden="true">🏆</span>
      <div><b>{w.firstName}</b> <span className="s">{w.telegram} · {w.ticket}</span><div className="s">won {w.prize}{dated ? ` · ${new Date(w.drawnAt).toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai', day: 'numeric', month: 'short', year: 'numeric' })}` : ''}</div></div></div>
  ))}</div>;
}
