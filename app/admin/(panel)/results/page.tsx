import { requireOwner } from '@/lib/auth';
import { q } from '@/lib/db';
import { PERIOD_LABEL, SOURCE_LABEL, day } from '@/lib/format';
import { deleteResult, saveResult } from '../actions';

type Res = { id: number; robot_id: number; robot: string; period: string; source: string; return_pct: string; max_dd_pct: string; trades: number; win_pct: string | null; lot: string | null; from_date: string | null; to_date: string | null; verify_url: string | null; updated_at: string };

export default async function Results(props: { searchParams: Promise<{ ok?: string }> }) {
  const searchParams = await props.searchParams;
  await requireOwner();
  const robots = await q<{ id: number; name: string }>('SELECT id, name FROM robots ORDER BY sort_order');
  const rows = await q<Res>(`SELECT x.*, r.name AS robot FROM results x JOIN robots r ON r.id = x.robot_id ORDER BY r.sort_order DESC, x.source, CASE x.period WHEN '30D' THEN 1 WHEN '90D' THEN 2 ELSE 3 END`);
  const badge = (s: string) => <span className={'b ' + (s === 'REAL' ? 'b-green' : s === 'DEMO' ? 'b-blue' : 'b-gold')}>{SOURCE_LABEL[s]}</span>;
  return (
    <>
      <div className="top"><div><h1>Rezultatet</h1><p className="sub">Këto shfaqen te faqja "Rezultatet". Ruajtja e të njëjtit robot + periudhë + burim e zëvendëson rreshtin e vjetër.</p></div></div>
      {searchParams.ok && <div className="ok">Rezultati u ruajt.</div>}
      <form action={saveResult} className="card" style={{ marginBottom: 18 }}>
        <h2 style={{ fontSize: 17, marginBottom: 14 }}>Shto / përditëso rezultat</h2>
        <div className="form">
          <div><label htmlFor="robot">Roboti</label><select id="robot" name="robot">{robots.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
          <div><label htmlFor="period">Periudha</label><select id="period" name="period"><option value="30D">30 ditët e fundit</option><option value="90D">90 ditët e fundit</option><option value="YEAR">Viti</option></select></div>
          <div><label htmlFor="source">Burimi</label><select id="source" name="source"><option value="REAL">Llogari reale</option><option value="DEMO">Demo</option><option value="BACKTEST">Backtest</option></select></div>
          <div><label htmlFor="ret">Fitimi / humbja (%)</label><input id="ret" name="ret" type="number" step="0.1" required /></div>
          <div><label htmlFor="dd">Rënia maksimale (%)</label><input id="dd" name="dd" type="number" step="0.01" min={0} required /></div>
          <div><label htmlFor="trades">Tregtime</label><input id="trades" name="trades" type="number" min={0} required /></div>
          <div><label htmlFor="win">Fituese (%)</label><input id="win" name="win" type="number" step="0.1" /></div>
          <div><label htmlFor="lot">Lot</label><input id="lot" name="lot" placeholder="0.02" /></div>
          <div><label htmlFor="from">Nga data</label><input id="from" name="from" type="date" /></div>
          <div><label htmlFor="to">Deri më</label><input id="to" name="to" type="date" /></div>
          <div style={{ gridColumn: 'span 2' }}><label htmlFor="verify">Linku i verifikimit</label><input id="verify" name="verify" placeholder="https://www.myfxbook.com/… (për real/demo)" /></div>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}><button className="btn btn-red">Ruaj rezultatin</button></div>
      </form>
      <div className="tblwrap">
        <table className="tbl">
          <thead><tr><th>Roboti</th><th>Periudha</th><th>Burimi</th><th>Fitimi</th><th>Rënia maks.</th><th>Tregtime</th><th>Fituese</th><th>Lot</th><th>Datat</th><th>Verifikimi</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.robot}</td><td>{PERIOD_LABEL[r.period]}</td><td>{badge(r.source)}</td>
                <td className="mono" style={{ color: Number(r.return_pct) >= 0 ? 'var(--green)' : '#FF8A90' }}>{Number(r.return_pct) >= 0 ? '+' : ''}{Number(r.return_pct).toFixed(1)}%</td>
                <td className="mono">{Number(r.max_dd_pct).toFixed(2)}%</td><td className="mono">{r.trades.toLocaleString('en-US')}</td>
                <td className="mono">{r.win_pct ? Number(r.win_pct).toFixed(1) + '%' : '—'}</td><td className="mono">{r.lot || '—'}</td>
                <td className="small">{day(r.from_date)} – {day(r.to_date)}</td>
                <td>{r.verify_url ? <a href={r.verify_url} target="_blank" rel="noopener">Hap</a> : <span className="small">—</span>}</td>
                <td><form action={deleteResult}><input type="hidden" name="id" value={r.id} /><button className="btn btn-sm">Fshi</button></form></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
