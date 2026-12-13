import Link from 'next/link';
import { requireOwner } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { bannerUrl, G_COLS, money, phaseOf, type Giveaway } from '@/lib/giveaways';
import { dtDubai } from '@/lib/format';
import { STATUS_UI } from './form';

const PHASE_NOTE: Record<string, string> = { UPCOMING: 'nis më vonë', CLOSED: 'regjistrimet mbyllur' };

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
      (SELECT e.full_name FROM giveaway_draws d JOIN giveaway_entries e ON e.id = d.entry_id WHERE d.giveaway_id = g.id AND d.status = 'WINNER') AS winner
     FROM giveaways g ${where} ORDER BY g.created_at DESC`);
  const K = (k: string, v: string | number, s?: string) => <div className="card kpi"><div className="k">{k}</div><div className="v">{v}</div>{s && <div className="s">{s}</div>}</div>;
  return (<>
    <div className="top"><div><h1>Giveaways</h1><p className="sub">Dhurata me short të rastësishëm, të drejtë dhe të verifikueshëm.</p></div>
      <div className="row"><a className="btn" href="/giveaways" target="_blank" rel="noreferrer">Faqja publike ↗</a><Link href="/admin/giveaways/new" className="btn btn-red">+ Giveaway i ri</Link></div></div>
    <div className="grid kpis">
      {K('Total Giveaways', st?.total ?? 0)}{K('Active Giveaways', st?.active ?? 0)}{K('Total Entries', (st?.entries ?? 0).toLocaleString('en'))}{K('Unique Participants', (st?.unique_people ?? 0).toLocaleString('en'), 'sipas email-it')}
    </div>
    <div className="grid kpis" style={{ marginTop: 14 }}>
      {K('Total Winners', st?.winners ?? 0)}{K('Total Prize Value', money(Number(st?.prize_value ?? 0)), 'çmimet e shortuara')}{K('Claimed Prizes', `${st?.claimed ?? 0} / ${st?.winners ?? 0}`)}
    </div>
    <div className="filters" style={{ marginTop: 22 }}>
      {[['all', 'Të gjitha'], ['active', 'Në vazhdim'], ['done', 'Përfunduara'], ['archived', 'Arkivuara']].map(([k, l]) => <Link key={k} href={`/admin/giveaways?f=${k}`} className={`chip${f === k ? ' on' : ''}`}>{l}</Link>)}
    </div>
    {rows.length ? (
      <div className="tblwrap"><table className="tbl">
        <thead><tr><th></th><th>Giveaway</th><th>Statusi</th><th>Çmimi</th><th>Pjesëmarrës</th><th>Fituesi</th><th>Krijuar</th><th></th></tr></thead>
        <tbody>{rows.map((g) => {
          const ph = phaseOf(g); const [l, c] = STATUS_UI[g.status];
          return (<tr key={g.id}>
            <td>{bannerUrl(g) ? <img src={bannerUrl(g)!} alt="" className="gw-adm-img" /> : <div className="gw-adm-img" style={{ display: 'grid', placeItems: 'center' }}>🎁</div>}</td>
            <td><Link href={`/admin/giveaways/${g.id}`} style={{ color: 'var(--text)', fontWeight: 600 }}>{g.title}</Link><div className="small mono">/giveaways/{g.slug}</div></td>
            <td><span className={`b ${c}`}>{l}</span> {!g.published && g.status !== 'DRAFT' && <span className="b b-gray">i fshehur</span>}{PHASE_NOTE[ph] && g.status !== 'CLOSED' && <div className="small">{PHASE_NOTE[ph]}</div>}</td>
            <td>{g.prize_name}<div className="small">{money(g.prize_value_cents, g.currency)}</div></td>
            <td className="mono">{g.active_entries}{g.entries !== g.active_entries && <span className="small"> / {g.entries}</span>}</td>
            <td>{g.winner ? <>🏆 {g.winner}</> : <span className="small">—</span>}</td>
            <td className="small">{dtDubai(g.created_at)}</td>
            <td><Link href={`/admin/giveaways/${g.id}`} className="btn btn-sm">Hap</Link></td>
          </tr>);
        })}</tbody>
      </table></div>
    ) : <div className="card" style={{ textAlign: 'center', padding: 40 }}><div style={{ fontSize: 40 }}>🎁</div><p>Ende pa giveaways.</p><Link href="/admin/giveaways/new" className="btn btn-red">+ Krijo të parin</Link></div>}
  </>);
}
