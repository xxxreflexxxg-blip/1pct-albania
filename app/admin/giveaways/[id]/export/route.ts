// Eksporti CSV i pjesëmarrësve të një giveaway. Vetëm owner-i.
import { requireOwner } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { audit, json, ticketStr } from '@/lib/giveaways';

export const dynamic = 'force-dynamic';
const cell = (v: unknown) => { let s = v == null ? '' : String(v); if (/^[=+@\t\r]/.test(s) || /^-(?![\d.])/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await requireOwner();
  const id = Number((await ctx.params).id);
  const g = await one<{ slug: string }>('SELECT slug FROM giveaways WHERE id = $1', [id]);
  if (!g) return new Response('Not found', { status: 404 });
  const rows = await q<Record<string, unknown>>(`SELECT e.ticket, e.full_name, e.email, e.telegram, e.status, e.created_at, e.verified_at, e.risk_score, e.risk_flags, e.disqualify_reason,
      (SELECT count(*) FROM giveaway_entries x WHERE x.giveaway_id = e.giveaway_id AND x.ip_hash = e.ip_hash)::int AS same_network,
      (SELECT d.status || COALESCE(' · ' || p.name, '') FROM giveaway_draws d LEFT JOIN giveaway_prizes p ON p.id = d.prize_id WHERE d.entry_id = e.id ORDER BY d.round DESC LIMIT 1) AS draw_status
     FROM giveaway_entries e WHERE e.giveaway_id = $1 ORDER BY e.ticket`, [id]);
  const head = ['ticket', 'full_name', 'email', 'telegram', 'status', 'registered_at', 'email_verified_at', 'risk_score', 'risk_flags', 'same_network_entries', 'disqualify_reason', 'winner'];
  const body = [head, ...rows.map((r) => [ticketStr(Number(r.ticket)), r.full_name, r.email, r.telegram, r.status, r.created_at, r.verified_at, r.risk_score, json<string[]>(r.risk_flags, []).join(' '), r.same_network, r.disqualify_reason, r.draw_status ?? ''])]
    .map((r) => r.map(cell).join(',')).join('\n');
  await audit(null, id, 'EXPORT_CSV', { rows: rows.length }, s.uid);
  return new Response('﻿' + body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="giveaway-${g.slug}-participants.csv"`, 'Cache-Control': 'no-store' } });
}
