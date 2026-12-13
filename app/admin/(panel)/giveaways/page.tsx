import Link from 'next/link';
import { requireOwner } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { bannerUrl, G_COLS, money, phaseOf, type Giveaway } from '@/lib/giveaways';
import { humanStatus } from './form';


export default async function GiveawaysAdmin(props: { searchParams: Promise<{ f?: string }> }) {
  await requireOwner();
  const f = (await props.searchParams).f || 'all';
  const st = await one<Record<string, number>>(`SELECT
      (SELECT count(*) FROM giveaways)::int AS total,
      (SELECT count(*) FROM giveaways WHERE status IN ('ACTIVE','PAUSED') AND (ends_at IS NULL OR ends_at > now()))::int AS active,
      (SELECT count(*) FROM giveaway_entries)::int AS entries,
      (SELECT count(DISTINCT email_norm) FROM giveaway_entries)::int AS unique_people,
      (SELECT count(*) FROM giveaway_draws WHERE status = 'WINNER')::int AS winners,
      (SELECT COALESCE(sum(g.prize_value_cents),0) FROM giveaways g WHERE EXISTS (SELECT 1 FROM giveaway_draws d WHERE d.giveaway_id = g.id AND d.status = 'WINNER'))::bigint AS prize_value,
      (SELECT count(*) FROM giveaway_draws WHERE status = 'WINNER' AND claim_status IN ('CLAIMED','DELIVERED'))::int AS claimed`);
  const where = f === 'active' ? `WHERE g.status IN ('DRAFT','ACTIVE','PAUSED','CLOSED')` : f === 'done' ? `WHERE g.status = 'COMPLETED'` : f === 'archived' ? `WHERE g.status = 'ARCHIVED'` : `WHERE g.status <> 'ARCHIVED'`;
  const rows = await q<Giveaway & { entries: number; active_entries: number; winner: string | null }>(`SELECT ${G_COLS},
      (SELECT count(*) FROM giveaway_entries e WHERE e.giveaway_id = g.id)::int AS entries,
      (SELECT count(*) FROM giveaway_entries e WHERE e.giveaway_id = g.id AND e.status = 'ACTIVE')::int AS active_entries,
      (SELECT string_agg(split_part(e.full_name, ' ', 1), ', ' ORDER BY d.slot) FROM giveaway_draws d JOIN giveaway_entries e ON e.id = d.entry_id WHERE d.giveaway_id = g.id AND d.status = 'WINNER') AS winner
     FROM giveaways g ${where} ORDER BY g.created_at DESC`);
  const stat = (k: string, v: string | number) => <div><div className="small">{k}</div><div style={{ font: '800 22px Sora', marginTop: 2 }}>{v}</div></div>;
  return (<>
    <div className="top"><div><h1>Giveaways</h1><p className="sub">Krijo një giveaway, ndaj linkun, pastaj bëj shortin me një klik.</p></div>
      <div className="row"><a className="btn" href="/giveaways" target="_blank" rel="noreferrer">Faqja publike ↗</a><Link href="/admin/giveaways/new" className="btn btn-red">+ Giveaway i ri</Link></div></div>
    <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 16 }} data-stats>
      {stat('Total Giveaways', st?.total ?? 0)}{stat('Active Giveaways', st?.active ?? 0)}{stat('Total Entries', (st?.entries ?? 0).toLocaleString('en'))}{stat('Unique Participants', (st?.unique_people ?? 0).toLocaleString('en'))}
      {stat('Total Winners', st?.winners ?? 0)}{stat('Total Prize Value', money(Number(st?.prize_value ?? 0)))}{stat('Claimed Prizes', `${st?.claimed ?? 0} / ${st?.winners ?? 0}`)}
    </div>
    <div className="filters" style={{ marginTop: 22 }}>
      {[['all', 'Të gjitha'], ['active', 'Në vazhdim'], ['done', 'Përfunduara'], ['archived', 'Arkivuara']].map(([k, l]) => <Link key={k} href={`/admin/giveaways?f=${k}`} className={`chip${f === k ? ' on' : ''}`}>{l}</Link>)}
    </div>
    {rows.length ? (
      <div className="grid" style={{ gap: 10 }}>
        {rows.map((g) => {
          const [l, c] = humanStatus(g, phaseOf(g));
          return (<Link key={g.id} href={`/admin/giveaways/${g.id}`} className="card" style={{ display: 'flex', alignItems: 'center', gap: 16, padding: 14, color: 'inherit' }}>
            {bannerUrl(g) ? <img src={bannerUrl(g)!} alt="" className="gw-adm-img" style={{ width: 88, height: 56 }} /> : <div className="gw-adm-img" style={{ width: 88, height: 56, display: 'grid', placeItems: 'center', fontSize: 24 }}>🎁</div>}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 16 }}>{g.title}</div>
              <div className="small">🏆 {g.prize_name} · {g.active_entries.toLocaleString('en')} pjesëmarrës{g.winner ? ` · 🏆 ${g.winner.length > 60 ? g.winner.slice(0, 60) + '…' : g.winner}` : ''}</div>
            </div>
            <span className={`b ${c}`}>{l}</span>
            <span className="small" aria-hidden="true">›</span>
          </Link>);
        })}
      </div>
    ) : <div className="card" style={{ textAlign: 'center', padding: 40 }}><div style={{ fontSize: 40 }}>🎁</div><p>Ende pa giveaways.</p><Link href="/admin/giveaways/new" className="btn btn-red">+ Krijo të parin</Link></div>}
  </>);
}
