// Ekrani i plotë i shortit për transmetim live. Fituesi lexohet nga databaza (i ruajtur para animacionit),
// prandaj rifreskimi ose përsëritja tregon gjithmonë të njëjtin fitues. Asnjë email apo e dhënë private nuk dërgohet këtu.
import crypto from 'node:crypto';
import { notFound } from 'next/navigation';
import { requireOwner } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { bannerUrl, eligibleCount, firstName, G_COLS, maskTelegram, money, ticketStr, type Giveaway } from '@/lib/giveaways';
import { pickWinner } from '@/app/admin/(panel)/giveaways/actions';
import { DrawButton } from '@/app/admin/(panel)/giveaways/client';
import { Stage } from './stage';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Live draw — 1% Albania', robots: { index: false, follow: false } };
const maskName = (full: string) => { const f = firstName(full); return f.length <= 2 ? f[0] + '•••' : f.slice(0, 2) + '•'.repeat(Math.min(5, Math.max(3, f.length - 2))); };

export default async function Live(props: { params: Promise<{ id: string }> }) {
  await requireOwner();
  const id = Number((await props.params).id);
  const g = Number.isInteger(id) ? await one<Giveaway>(`SELECT ${G_COLS} FROM giveaways g WHERE g.id = $1`, [id]) : null;
  if (!g) notFound();
  const d = await one<{ entry_id: number; ticket: number; eligible_count: number; eligible_ids: number[]; round: number; drawn_at: string }>(
    `SELECT entry_id, ticket, eligible_count, eligible_ids, round, drawn_at FROM giveaway_draws WHERE giveaway_id = $1 AND status = 'WINNER'`, [id]);

  if (!d) {
    const n = await eligibleCount(id);
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: 'radial-gradient(800px 400px at 50% 30%, #D9262F22, transparent 70%), #04060A' }}>
        <div className="card" style={{ maxWidth: 560, width: '100%', display: 'grid', gap: 16, textAlign: 'center' }}>
          <div style={{ fontSize: 44 }}>🎲</div>
          <h1 style={{ fontSize: 26 }}>{g.title}</h1>
          <p className="sub" style={{ margin: 0 }}>{n.toLocaleString('en')} eligible participants · Prize: {g.prize_name}</p>
          {g.status === 'DRAFT' ? <p className="alert" style={{ margin: 0 }}>Giveaway është draft.</p> : <DrawButton id={id} eligible={n} action={pickWinner} />}
          <a href={`/admin/giveaways/${id}`} className="small">← Kthehu te paneli</a>
        </div>
      </div>
    );
  }

  // pjesëmarrësit për rrotullimin: emra dhe Telegram të maskuar + bileta (maks. 160, të përzier)
  const ids = d.eligible_ids.filter((x) => x !== d.entry_id);
  for (let i = ids.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const sample = ids.slice(0, 160);
  const rows = sample.length ? await q<{ full_name: string; telegram: string; ticket: number }>('SELECT full_name, telegram, ticket FROM giveaway_entries WHERE id = ANY($1::int[])', [sample]) : [];
  const w = (await one<{ full_name: string; telegram: string }>('SELECT full_name, telegram FROM giveaway_entries WHERE id = $1', [d.entry_id]))!;
  return (
    <Stage
      backHref={`/admin/giveaways/${id}`}
      title={g.title}
      prize={g.prize_name}
      prizeValue={g.prize_value_cents ? money(g.prize_value_cents, g.currency) : ''}
      image={bannerUrl(g)}
      eligible={d.eligible_count}
      round={d.round}
      pool={rows.map((r) => ({ name: maskName(r.full_name), tg: maskTelegram(r.telegram), ticket: ticketStr(r.ticket) }))}
      winner={{ name: firstName(w.full_name), tg: maskTelegram(w.telegram), ticket: ticketStr(d.ticket), masked: maskName(w.full_name) }}
    />
  );
}
