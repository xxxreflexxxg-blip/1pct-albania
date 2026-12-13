import { phaseOf, type Giveaway } from '@/lib/giveaways';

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
