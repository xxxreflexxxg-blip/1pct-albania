import Link from 'next/link';
import { requireOwner } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { configHistory, getConfig, RANKS, HARD_CAP_BPS } from '@/lib/aff/config';
import { groupProfit, profitRows, simulate, ZERO, type Costs } from '@/lib/aff/profit';
import { riskBand } from '@/lib/aff/engine';
import { RankBadge } from '@/components/aff/rank';
import { FileField } from '@/components/aff/client';
import { adjustOrder, appealDecision, heldCommission, publishSettings, resyncOrder, reviewFlag, reviewOrder, runJobs, saveCampaign, saveCosts, saveMaterial, toggleCampaign, toggleMaterial, withdrawalAction } from './actions';

export const dynamic = 'force-dynamic';
type SP = Record<string, string | undefined>;
const TABS: [string, string][] = [['overview', 'Përmbledhje'], ['list', 'Partnerët'], ['commissions', 'Komisionet'], ['withdrawals', 'Tërheqjet'], ['fraud', 'Qendra e mashtrimit'], ['profit', 'Fitimi'], ['settings', 'Rregullat'], ['materials', 'Materialet'], ['audit', 'Auditimi']];
const eur = (c: number) => (c < 0 ? '−' : '') + '€' + (Math.abs(c) / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (b: number) => (b / 100).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + '%';
const dt = (v: string | null) => (v ? new Date(v).toLocaleString('sq-AL', { timeZone: 'Asia/Dubai', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const H = (n: string, v: string | number) => <input type="hidden" name={n} value={v} />;
const Reason = ({ ph = 'Arsyeja (e detyrueshme)' }: { ph?: string }) => <input name="reason" placeholder={ph} required minLength={3} style={{ minWidth: 180 }} />;

export default async function AffAdmin(props: { searchParams: Promise<SP> }) {
  await requireOwner();
  const sp = await props.searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : 'overview';
  return (<>
    <div className="top"><div><h1>Partnerët · The 1% Partners</h1><p className="sub">Programi me 3 nivele, portofoli, tërheqjet dhe mbrojtja nga mashtrimi.</p></div>
      <div className="row" style={{ gap: 6 }}>
        <form action={runJobs}>{H('job', 'release')}{H('tab', tab)}<button className="btn btn-sm">Liro komisionet e maturuara</button></form>
        <form action={runJobs}>{H('job', 'ranks')}{H('tab', tab)}<button className="btn btn-sm">Rillogarit rangjet</button></form>
        <form action={runJobs}>{H('job', 'reconcile')}{H('tab', tab)}<button className="btn btn-sm">Rakordim tani</button></form>
      </div></div>
    <nav className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>{TABS.map(([k, l]) => <Link key={k} href={`?tab=${k}`} className={`btn btn-sm ${k === tab ? 'btn-red' : ''}`}>{l}</Link>)}</nav>
    {sp.ok && <div className="ok">U krye{sp.released ? ` · u liruan ${sp.released} komisione, ${sp.reserves} rezerva` : ''}{sp.ranks ? ` · rangje të ndryshuara ${sp.ranks}` : ''}{sp.recon ? ` · gjetje në rakordim: ${sp.recon}` : ''}.</div>}
    {sp.err && <div className="alert">Gabim: {decodeURIComponent(sp.err)}</div>}
    {tab === 'overview' && <Overview />}
    {tab === 'list' && <List sp={sp} />}
    {tab === 'commissions' && <Commissions sp={sp} />}
    {tab === 'withdrawals' && <Withdrawals sp={sp} />}
    {tab === 'fraud' && <Fraud />}
    {tab === 'profit' && <Profit sp={sp} />}
    {tab === 'settings' && <Settings />}
    {tab === 'materials' && <Materials />}
    {tab === 'audit' && <Audit />}
  </>);
}

async function Overview() {
  const cfg = await getConfig();
  const o = await one<Record<string, number>>(`SELECT
     (SELECT count(*)::int FROM affiliates) AS total,
     (SELECT count(*)::int FROM affiliates a WHERE a.status = 'ACTIVE' AND (EXISTS (SELECT 1 FROM aff_clicks c WHERE c.affiliate_id = a.id AND c.created_at > now() - interval '90 days') OR EXISTS (SELECT 1 FROM aff_commissions x WHERE x.affiliate_id = a.id AND x.sale_at > now() - interval '90 days'))) AS active,
     (SELECT count(DISTINCT affiliate_id)::int FROM aff_commissions WHERE level = 1 AND status IN ('AVAILABLE','PROCESSING','PAID') AND sale_at > now() - interval '90 days') AS qualified,
     (SELECT count(*)::int FROM affiliates WHERE created_at > now() - interval '30 days') AS new30,
     (SELECT COALESCE(sum(amount_cents),0)::int FROM orders WHERE aff_status = 'COMMISSIONED' AND payment_status = 'PAID') AS revenue,
     (SELECT COALESCE(sum(amount_cents),0)::int FROM aff_commissions WHERE level = 1 AND status NOT IN ('REVERSED','CANCELLED')) AS l1,
     (SELECT COALESCE(sum(amount_cents),0)::int FROM aff_commissions WHERE level = 2 AND status NOT IN ('REVERSED','CANCELLED')) AS l2,
     (SELECT COALESCE(sum(amount_cents),0)::int FROM aff_commissions WHERE level = 3 AND status NOT IN ('REVERSED','CANCELLED')) AS l3,
     (SELECT COALESCE(sum(amount_cents),0)::int FROM aff_ledger WHERE account LIKE 'aff:%:pending') AS pending,
     (SELECT COALESCE(sum(amount_cents),0)::int FROM aff_ledger WHERE account LIKE 'aff:%:reserved') AS reserved,
     (SELECT COALESCE(sum(amount_cents),0)::int FROM aff_ledger WHERE account LIKE 'aff:%:available') AS available,
     (SELECT COALESCE(sum(amount_cents),0)::int FROM aff_ledger WHERE account LIKE 'aff:%:frozen') AS frozen,
     (SELECT COALESCE(sum(amount_cents),0)::int FROM aff_withdrawals WHERE status IN ('REQUESTED','UNDER_REVIEW','APPROVED','PROCESSING')) AS wd_open,
     (SELECT count(*)::int FROM orders WHERE aff_affiliate_id IS NOT NULL AND payment_status IN ('PAID','REFUNDED')) AS aff_orders,
     (SELECT count(*)::int FROM orders WHERE aff_affiliate_id IS NOT NULL AND payment_status = 'REFUNDED') AS aff_refunded,
     (SELECT count(*)::int FROM orders WHERE aff_affiliate_id IS NOT NULL AND dispute_status IS NOT NULL) AS disputes,
     (SELECT count(*)::int FROM orders WHERE aff_affiliate_id IS NOT NULL AND dispute_status = 'lost') AS lost`);
  const x = o!;
  const from = new Date(Date.now() - 90 * 86400_000).toISOString().slice(0, 10), to = new Date().toISOString().slice(0, 10);
  const prof = (await profitRows(from, to)).filter((r) => r.comm > 0 || r.affiliate);
  const contrib = prof.reduce((s, r) => s + r.contribution, 0);
  const recon = await q<{ kind: string; ok: boolean; findings: unknown; created_at: string }>('SELECT kind, ok, findings, created_at FROM aff_recon_runs ORDER BY id DESC LIMIT 4');
  const k = (l: string, v: string, s?: string) => <div className="card kpi"><div className="k">{l}</div><div className="v" style={{ fontSize: 24 }}>{v}</div>{s && <div className="s">{s}</div>}</div>;
  const comm = x.l1 + x.l2 + x.l3;
  return (<>
    <div className="row" style={{ gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
      <span className={`b ${cfg.programEnabled ? 'b-green' : 'b-gray'}`}>PROGRAMI {cfg.programEnabled ? 'AKTIV' : 'JOAKTIV'}</span>
      <span className={`b ${cfg.levels.l1.enabled ? 'b-green' : 'b-gray'}`}>NIVELI 1 {cfg.levels.l1.enabled ? 'ON' : 'OFF'}</span>
      <span className={`b ${cfg.levels.l2.enabled ? 'b-gold' : 'b-gray'}`}>NIVELI 2 {cfg.levels.l2.enabled ? 'ON' : 'OFF'}</span>
      <span className={`b ${cfg.levels.l3.enabled ? 'b-gold' : 'b-gray'}`}>NIVELI 3 {cfg.levels.l3.enabled ? 'ON' : 'OFF'}</span>
      <span className="b b-blue">KUFIRI {pct(cfg.maxTotalBps)}</span><span className="b b-gray">VERSIONI {cfg.version || 'default'}</span></div>
    <div className="grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 12 }}>
      {k('Partnerë gjithsej', String(x.total))}{k('Aktivë (90 ditë)', String(x.active))}{k('Të kualifikuar', String(x.qualified))}{k('Regjistrime (30 ditë)', String(x.new30))}
      {k('Të ardhura nga partnerët', eur(x.revenue))}{k('Komisione direkte (N1)', eur(x.l1))}{k('Komisione N2', eur(x.l2))}{k('Komisione N3', eur(x.l3))}
      {k('Mbetja e kompanisë', eur(x.revenue - comm), 'para shpenzimeve të tjera')}{k('Detyrime në pritje', eur(x.pending + x.frozen), `ngrirë ${eur(x.frozen)}`)}{k('Rezerva', eur(x.reserved))}{k('Bilance të disponueshme', eur(x.available))}
      {k('Tërheqje në pritje', eur(x.wd_open))}{k('Shkalla e rimbursimeve', x.aff_orders ? ((x.aff_refunded / x.aff_orders) * 100).toFixed(1) + '%' : '0%')}
      {k('Shkalla e chargeback', x.aff_orders ? ((x.lost / x.aff_orders) * 100).toFixed(1) + '%' : '0%', `${x.disputes} kontestime`)}{k('Kontributi pas shpenzimeve (90 ditë)', eur(contrib), 'shitjet me partner')}
    </div>
    <div className="sect" style={{ marginTop: 22 }}><h2>Rakordimet e fundit</h2></div>
    <div className="tblwrap"><table className="tbl"><tbody>{recon.length === 0 ? <tr><td className="small">Ende s’ka rakordim. Shtyp “Rakordim tani”.</td></tr> : recon.map((r, i) => <tr key={i}><td>{dt(r.created_at)}</td><td>{r.kind}</td><td><span className={`b ${r.ok ? 'b-green' : 'b-red'}`}>{r.ok ? 'OK' : 'GJETJE'}</span></td><td className="small mono" style={{ maxWidth: 520, overflowWrap: 'anywhere' }}>{r.ok ? '' : JSON.stringify(r.findings).slice(0, 400)}</td></tr>)}</tbody></table></div>
  </>);
}

async function List({ sp }: { sp: SP }) {
  const term = (sp.q || '').trim().slice(0, 60), st = ['ACTIVE', 'UNDER_REVIEW', 'SUSPENDED'].includes(sp.s || '') ? sp.s! : '';
  const rows = await q<{ id: number; public_name: string; code: string; email: string; status: string; rank: string; risk_score: number; kyc_status: string; sponsor: string | null; invited: number; sales: number; earned: number; created_at: string }>(
    `SELECT a.id, a.public_name, a.code, c.email, a.status, a.rank, a.risk_score, a.kyc_status, s.public_name AS sponsor,
            (SELECT count(*)::int FROM affiliates x WHERE x.sponsor_id = a.id) AS invited,
            (SELECT count(*)::int FROM aff_commissions m WHERE m.affiliate_id = a.id AND m.level = 1 AND m.status NOT IN ('REVERSED','CANCELLED')) AS sales,
            (SELECT COALESCE(sum(amount_cents),0)::int FROM aff_commissions m WHERE m.affiliate_id = a.id AND m.status NOT IN ('REVERSED','CANCELLED')) AS earned, a.created_at
       FROM affiliates a JOIN customers c ON c.id = a.customer_id LEFT JOIN affiliates s ON s.id = a.sponsor_id
      WHERE ($1 = '' OR a.public_name ILIKE '%'||$1||'%' OR a.code ILIKE '%'||$1||'%' OR c.email ILIKE '%'||$1||'%') AND ($2 = '' OR a.status = $2)
      ORDER BY a.created_at DESC LIMIT 300`, [term, st]);
  return (<>
    <form className="row" style={{ gap: 8, marginBottom: 12, flexWrap: 'wrap' }}><input type="hidden" name="tab" value="list" /><input name="q" defaultValue={term} placeholder="Emër, kod ose email" style={{ maxWidth: 300 }} />
      <select name="s" defaultValue={st} style={{ maxWidth: 200 }}><option value="">Të gjithë</option><option value="ACTIVE">Aktivë</option><option value="UNDER_REVIEW">Në shqyrtim</option><option value="SUSPENDED">Pezulluar</option></select><button className="btn">Kërko</button></form>
    <div className="tblwrap"><table className="tbl"><thead><tr><th>Partneri</th><th>Statusi</th><th>Rangu</th><th>Rreziku</th><th>KYC</th><th>Sponsori</th><th>Të ftuar</th><th>Shitje</th><th>Fituar</th><th>Që nga</th></tr></thead>
      <tbody>{rows.length === 0 ? <tr><td colSpan={10} className="small">Ende s’ka partnerë.</td></tr> : rows.map((r) => <tr key={r.id}>
        <td><Link href={`/admin/affiliates/${r.id}`}><b>{r.public_name}</b></Link><div className="small mono">{r.code} · {r.email}</div></td>
        <td><span className={`b ${r.status === 'ACTIVE' ? 'b-green' : r.status === 'SUSPENDED' ? 'b-red' : 'b-gold'}`}>{r.status}</span></td><td><RankBadge rank={r.rank} /></td>
        <td><span className={`b ${r.risk_score >= 50 ? 'b-red' : r.risk_score >= 25 ? 'b-gold' : 'b-gray'}`}>{r.risk_score}</span></td><td>{r.kyc_status}</td><td>{r.sponsor || '—'}</td><td>{r.invited}</td><td>{r.sales}</td><td className="mono">{eur(r.earned)}</td><td>{dt(r.created_at)}</td></tr>)}</tbody></table></div>
  </>);
}

async function Commissions({ sp }: { sp: SP }) {
  const review = await q<{ id: number; number: number; amount_cents: number; aff_note: string | null; affiliate: string }>(
    `SELECT o.id, o.number, o.amount_cents, o.aff_note, a.public_name AS affiliate FROM orders o JOIN affiliates a ON a.id = o.aff_affiliate_id WHERE o.aff_status = 'REVIEW' ORDER BY o.created_at DESC`);
  const held = await q<{ id: number; public_id: string; number: number; affiliate: string; level: number; amount_cents: number; risk_score: number }>(
    `SELECT c.id, c.public_id, o.number, a.public_name AS affiliate, c.level, c.amount_cents, a.risk_score FROM aff_commissions c JOIN orders o ON o.id = c.order_id JOIN affiliates a ON a.id = c.affiliate_id WHERE c.status = 'UNDER_REVIEW' ORDER BY c.created_at`);
  const term = (sp.q || '').replace(/\D/g, '');
  const rows = await q<{ id: number; public_id: string; order_id: number; number: number; affiliate: string; level: number; rate_bps: number; base_cents: number; amount_cents: number; status: string; sale_at: string; aff_status: string | null; payment_status: string }>(
    `SELECT c.id, c.public_id, o.id AS order_id, o.number, a.public_name AS affiliate, c.level, c.rate_bps, c.base_cents, c.amount_cents, c.status, c.sale_at, o.aff_status, o.payment_status
       FROM aff_commissions c JOIN orders o ON o.id = c.order_id JOIN affiliates a ON a.id = c.affiliate_id WHERE ($1 = '' OR o.number::text = $1) AND ($2 = '' OR c.status = $2)
      ORDER BY c.created_at DESC LIMIT 200`, [term, sp.status || '']);
  const excluded = await q<{ number: number; aff_note: string | null; created_at: string }>(`SELECT number, aff_note, created_at FROM orders WHERE aff_status = 'EXCLUDED' ORDER BY created_at DESC LIMIT 30`);
  return (<>
    <div className="sect"><h2>Atribuime në shqyrtim manual ({review.length})</h2></div>
    {review.length === 0 ? <p className="small">Asnjë.</p> : <div className="tblwrap"><table className="tbl"><tbody>{review.map((r) => <tr key={r.id}><td className="mono">#GG-{r.number}</td><td>{r.affiliate}</td><td className="mono">{eur(r.amount_cents)}</td><td className="small">{r.aff_note}</td>
      <td><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><form action={reviewOrder} className="row" style={{ gap: 6 }}>{H('id', r.id)}<Reason />{H('decision', 'approve')}<button className="btn btn-sm btn-red">Aprovo</button></form></div>
        <form action={reviewOrder} className="row" style={{ gap: 6, marginTop: 6 }}>{H('id', r.id)}{H('decision', 'reject')}<Reason /><button className="btn btn-sm">Refuzo</button></form></td></tr>)}</tbody></table></div>}
    <div className="sect" style={{ marginTop: 18 }}><h2>Komisione në shqyrtim (rrezik ≥ 50) ({held.length})</h2></div>
    {held.length === 0 ? <p className="small">Asnjë.</p> : <div className="tblwrap"><table className="tbl"><tbody>{held.map((c) => <tr key={c.id}><td className="mono">{c.public_id}</td><td>#GG-{c.number}</td><td>{c.affiliate} <span className="b b-red">{c.risk_score}</span></td><td>N{c.level}</td><td className="mono">{eur(c.amount_cents)}</td>
      <td><form action={heldCommission} className="row" style={{ gap: 6 }}>{H('id', c.id)}{H('decision', 'approve')}<Reason ph="Shënim" /><button className="btn btn-sm btn-red">Aprovo</button></form>
        <form action={heldCommission} className="row" style={{ gap: 6, marginTop: 6 }}>{H('id', c.id)}{H('decision', 'cancel')}<Reason /><button className="btn btn-sm">Anulo</button></form></td></tr>)}</tbody></table></div>}
    <div className="sect" style={{ marginTop: 18 }}><h2>Të gjitha komisionet</h2></div>
    <form className="row" style={{ gap: 8, marginBottom: 10 }}><input type="hidden" name="tab" value="commissions" /><input name="q" placeholder="Nr. porosie" defaultValue={sp.q || ''} style={{ maxWidth: 160 }} />
      <select name="status" defaultValue={sp.status || ''} style={{ maxWidth: 200 }}><option value="">Çdo status</option>{['PENDING', 'UNDER_REVIEW', 'AVAILABLE', 'FROZEN', 'PROCESSING', 'PAID', 'REVERSED', 'CANCELLED'].map((s) => <option key={s}>{s}</option>)}</select><button className="btn">Filtro</button></form>
    <div className="tblwrap"><table className="tbl"><thead><tr><th>ID</th><th>Porosia</th><th>Partneri</th><th>Niveli</th><th>%</th><th>Baza</th><th>Komisioni</th><th>Statusi</th><th>Data</th><th>Veprime</th></tr></thead>
      <tbody>{rows.map((c) => <tr key={c.id}><td className="mono" style={{ fontSize: 12 }}>{c.public_id}</td><td><Link href={`/admin/orders/${c.order_id}`}>#GG-{c.number}</Link><div className="small">{c.payment_status}</div></td><td>{c.affiliate}</td><td>N{c.level}</td><td className="mono">{pct(c.rate_bps)}</td>
        <td className="mono">{eur(c.base_cents)}</td><td className="mono">{eur(c.amount_cents)}</td><td><span className="b b-gray">{c.status}</span></td><td>{dt(c.sale_at)}</td>
        <td>{c.level === 1 && <details><summary className="small">Rregullim çmimi</summary><form action={adjustOrder} style={{ display: 'grid', gap: 6, marginTop: 6 }}>{H('id', c.order_id)}<input name="amount" placeholder="Çmimi i ri i paguar (EUR)" required /><Reason /><button className="btn btn-sm">Rillogarit</button></form>
          <form action={resyncOrder} style={{ marginTop: 6 }}>{H('id', c.order_id)}<button className="btn btn-sm">Sinkronizo me porosinë</button></form></details>}</td></tr>)}</tbody></table></div>
    <div className="sect" style={{ marginTop: 18 }}><h2>Porosi të përjashtuara (të fundit)</h2></div>
    <div className="tblwrap"><table className="tbl"><tbody>{excluded.map((e, i) => <tr key={i}><td className="mono">#GG-{e.number}</td><td>{dt(e.created_at)}</td><td className="small">{e.aff_note}</td></tr>)}</tbody></table></div>
  </>);
}

async function Withdrawals({ sp }: { sp: SP }) {
  const st = sp.s || 'open';
  const rows = await q<{ id: number; public_id: string; affiliate_id: number; public_name: string; amount_cents: number; status: string; method: string; destination_masked: string; reason: string | null; payout_ref: string | null; requested_at: string; kyc_status: string; risk_score: number; payout_hold_until: string | null; has_proof: boolean }>(
    `SELECT w.id, w.public_id, w.affiliate_id, a.public_name, w.amount_cents, w.status, w.method, w.destination_masked, w.reason, w.payout_ref, w.requested_at, a.kyc_status, a.risk_score, a.payout_hold_until, (w.proof IS NOT NULL) AS has_proof
       FROM aff_withdrawals w JOIN affiliates a ON a.id = w.affiliate_id WHERE ($1 = 'all' OR ($1 = 'open' AND w.status IN ('REQUESTED','UNDER_REVIEW','APPROVED','PROCESSING')) OR w.status = $1) ORDER BY w.requested_at DESC LIMIT 200`, [st]);
  return (<>
    <div className="row" style={{ gap: 8, marginBottom: 10 }}>{['open', 'COMPLETED', 'REJECTED', 'all'].map((s) => <Link key={s} href={`?tab=withdrawals&s=${s}`} className={`btn btn-sm ${s === st ? 'btn-red' : ''}`}>{s === 'open' ? 'Të hapura' : s === 'all' ? 'Të gjitha' : s}</Link>)}
      <a className="btn btn-sm" href="/admin/affiliates/export?type=withdrawals">Eksporto CSV</a></div>
    {rows.length === 0 ? <p className="small">Asnjë tërheqje.</p> : <div className="tblwrap"><table className="tbl"><thead><tr><th>ID</th><th>Partneri</th><th>Shuma</th><th>Destinacioni</th><th>Kontrollet</th><th>Statusi</th><th>Veprime</th></tr></thead>
      <tbody>{rows.map((w) => <tr key={w.id}><td className="mono">{w.public_id}<div className="small">{dt(w.requested_at)}</div></td><td><Link href={`/admin/affiliates/${w.affiliate_id}`}>{w.public_name}</Link></td><td className="mono"><b>{eur(w.amount_cents)}</b></td>
        <td className="small">{w.destination_masked}<div><Link href={`/admin/affiliates/${w.affiliate_id}?reveal=${w.id}`}>Shfaq të plotë</Link></div></td>
        <td className="small">KYC {w.kyc_status} · rrezik {w.risk_score}{w.payout_hold_until && new Date(w.payout_hold_until) > new Date() ? ' · NË PRITJE SIGURIE' : ''}</td>
        <td><span className="b b-gray">{w.status}</span>{w.reason && <div className="small">{w.reason}</div>}{w.payout_ref && <div className="small mono">Ref {w.payout_ref}</div>}{w.has_proof && <div><a className="small" href={`/admin/affiliates/proof/${w.id}`} target="_blank">Konfirmimi</a></div>}</td>
        <td style={{ minWidth: 260 }}>
          {['REQUESTED', 'UNDER_REVIEW'].includes(w.status) && <form action={withdrawalAction} className="row" style={{ gap: 6 }}>{H('id', w.id)}{H('to', 'APPROVED')}<button className="btn btn-sm btn-red">Aprovo</button></form>}
          {w.status === 'APPROVED' && <form action={withdrawalAction} className="row" style={{ gap: 6 }}>{H('id', w.id)}{H('to', 'PROCESSING')}<button className="btn btn-sm">Në përpunim</button></form>}
          {['APPROVED', 'PROCESSING'].includes(w.status) && <form action={withdrawalAction} style={{ display: 'grid', gap: 6, marginTop: 6 }}>{H('id', w.id)}{H('to', 'COMPLETED')}<input name="ref" placeholder="Hash i transaksionit / ref. bankare" required /><FileField name="proof" accept="image/jpeg,image/png,application/pdf" label="Skedari kalon 5 MB. Ngarko një foto/PDF më të vogël." /><button className="btn btn-sm btn-red">Shëno të paguar</button></form>}
          {['REQUESTED', 'UNDER_REVIEW', 'APPROVED'].includes(w.status) && <form action={withdrawalAction} className="row" style={{ gap: 6, marginTop: 6 }}>{H('id', w.id)}{H('to', 'REJECTED')}<Reason /><button className="btn btn-sm">Refuzo</button></form>}
          {w.status === 'PROCESSING' && <form action={withdrawalAction} className="row" style={{ gap: 6, marginTop: 6 }}>{H('id', w.id)}{H('to', 'FAILED')}<Reason /><button className="btn btn-sm">Dështoi</button></form>}
        </td></tr>)}</tbody></table></div>}
    <p className="small">Pagesat bëhen jashtë sistemit (bankë / portofol). Asnjë pagesë nuk dërgohet automatikisht; shënoje të paguar vetëm pasi ta kesh kryer, me referencën e transaksionit.</p>
  </>);
}

async function Fraud() {
  const flags = await q<{ id: number; affiliate_id: number | null; public_name: string | null; signal: string; points: number; evidence: unknown; order_id: number | null; created_at: string }>(
    `SELECT f.id, f.affiliate_id, a.public_name, f.signal, f.points, f.evidence, f.order_id, f.created_at FROM aff_risk_flags f LEFT JOIN affiliates a ON a.id = f.affiliate_id WHERE f.status = 'OPEN' ORDER BY f.created_at DESC LIMIT 200`);
  const high = await q<{ id: number; public_name: string; risk_score: number; status: string }>(`SELECT id, public_name, risk_score, status FROM affiliates WHERE risk_score >= 25 ORDER BY risk_score DESC LIMIT 50`);
  const related = await q<{ reg_ip_hash: string; n: number; names: string }>(`SELECT reg_ip_hash, count(*)::int AS n, string_agg(public_name, ', ') AS names FROM affiliates WHERE reg_ip_hash IS NOT NULL GROUP BY reg_ip_hash HAVING count(*) > 1 ORDER BY n DESC LIMIT 20`);
  const shared = await q<{ n: number; names: string }>(`SELECT count(*)::int AS n, string_agg(public_name, ', ') AS names FROM affiliates WHERE payout_hash IS NOT NULL GROUP BY payout_hash HAVING count(*) > 1 LIMIT 20`);
  const frozen = await q<{ public_id: string; number: number; public_name: string; amount_cents: number }>(`SELECT c.public_id, o.number, a.public_name, c.amount_cents FROM aff_commissions c JOIN orders o ON o.id = c.order_id JOIN affiliates a ON a.id = c.affiliate_id WHERE c.status = 'FROZEN' ORDER BY c.created_at DESC LIMIT 50`);
  const disputes = await q<{ number: number; dispute_status: string; public_name: string | null }>(`SELECT o.number, o.dispute_status, a.public_name FROM orders o LEFT JOIN affiliates a ON a.id = o.aff_affiliate_id WHERE o.dispute_status IS NOT NULL ORDER BY o.updated_at DESC LIMIT 30`);
  const appeals = await q<{ id: number; public_name: string; message: string; created_at: string }>(`SELECT p.id, a.public_name, p.message, p.created_at FROM aff_appeals p JOIN affiliates a ON a.id = p.affiliate_id WHERE p.status = 'OPEN' ORDER BY p.created_at`);
  const history = await q<{ public_name: string | null; signal: string; status: string; resolution: string | null; reviewed_at: string | null; name: string | null }>(
    `SELECT a.public_name, f.signal, f.status, f.resolution, f.reviewed_at, u.name FROM aff_risk_flags f LEFT JOIN affiliates a ON a.id = f.affiliate_id LEFT JOIN users u ON u.id = f.reviewed_by WHERE f.status <> 'OPEN' ORDER BY f.reviewed_at DESC LIMIT 50`);
  return (<>
    <p className="small">Pikët: 0–24 normal · 25–49 verifikim shtesë · 50–79 komisionet mbahen · 80–100 hetim manual. Asnjë llogari nuk pezullohet automatikisht vetëm nga IP/pajisja e përbashkët.</p>
    <div className="sect"><h2>Sinjale të hapura ({flags.length})</h2></div>
    {flags.length === 0 ? <p className="small">Asnjë.</p> : <div className="tblwrap"><table className="tbl"><tbody>{flags.map((f) => <tr key={f.id}><td>{dt(f.created_at)}</td><td>{f.affiliate_id ? <Link href={`/admin/affiliates/${f.affiliate_id}`}>{f.public_name}</Link> : '—'}</td><td className="mono">{f.signal}</td><td>+{f.points}</td>
      <td className="small mono" style={{ maxWidth: 260, overflowWrap: 'anywhere' }}>{(typeof f.evidence === 'string' ? f.evidence : JSON.stringify(f.evidence))}</td>
      <td><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><form action={reviewFlag} className="row" style={{ gap: 6 }}>{H('id', f.id)}<Reason ph="Zgjidhja" />{H('decision', 'CONFIRMED')}<button className="btn btn-sm btn-red">Konfirmo</button></form><form action={reviewFlag} className="row" style={{ gap: 6 }}>{H('id', f.id)}<Reason ph="Zgjidhja" />{H('decision', 'DISMISSED')}<button className="btn btn-sm">Hidh poshtë</button></form></div></td></tr>)}</tbody></table></div>}
    <div className="grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 14, marginTop: 16 }}>
      <div className="card"><h2 style={{ fontSize: 16, marginBottom: 8 }}>Partnerë me rrezik të lartë</h2>{high.map((h) => <div key={h.id} className="row" style={{ justifyContent: 'space-between' }}><Link href={`/admin/affiliates/${h.id}`}>{h.public_name}</Link><span><span className={`b ${h.risk_score >= 50 ? 'b-red' : 'b-gold'}`}>{h.risk_score} · {riskBand(h.risk_score)}</span> {h.status}</span></div>)}{high.length === 0 && <p className="small">Asnjë.</p>}</div>
      <div className="card"><h2 style={{ fontSize: 16, marginBottom: 8 }}>Llogari të lidhura (e njëjta IP regjistrimi)</h2>{related.map((r, i) => <p key={i} className="small">{r.n} llogari: {r.names}</p>)}{related.length === 0 && <p className="small">Asnjë.</p>}
        <h2 style={{ fontSize: 16, margin: '12px 0 8px' }}>Destinacion pagese i përbashkët</h2>{shared.map((r, i) => <p key={i} className="small">{r.n} llogari: {r.names}</p>)}{shared.length === 0 && <p className="small">Asnjë.</p>}</div>
      <div className="card"><h2 style={{ fontSize: 16, marginBottom: 8 }}>Bilance të ngrira</h2>{frozen.map((f) => <p key={f.public_id} className="small">{f.public_id} · #GG-{f.number} · {f.public_name} · {eur(f.amount_cents)}</p>)}{frozen.length === 0 && <p className="small">Asnjë.</p>}
        <h2 style={{ fontSize: 16, margin: '12px 0 8px' }}>Kontestime (chargeback)</h2>{disputes.map((x, i) => <p key={i} className="small">#GG-{x.number} · {x.dispute_status} · {x.public_name || 'organike'}</p>)}{disputes.length === 0 && <p className="small">Asnjë.</p>}</div>
    </div>
    <div className="sect" style={{ marginTop: 18 }}><h2>Ankesa ({appeals.length})</h2></div>
    {appeals.map((p) => <div key={p.id} className="card" style={{ marginBottom: 8 }}><b>{p.public_name}</b> · <span className="small">{dt(p.created_at)}</span><p style={{ whiteSpace: 'pre-wrap' }}>{p.message}</p>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><form action={appealDecision} className="row" style={{ gap: 6 }}>{H('id', p.id)}<input name="reason" placeholder="Përgjigja për partnerin" required style={{ flex: 1 }} />{H('decision', 'ACCEPTED')}<button className="btn btn-sm btn-red">Prano</button></form><form action={appealDecision} className="row" style={{ gap: 6 }}>{H('id', p.id)}<input name="reason" placeholder="Përgjigja për partnerin" required style={{ flex: 1 }} />{H('decision', 'REJECTED')}<button className="btn btn-sm">Refuzo</button></form></div></div>)}
    <div className="sect" style={{ marginTop: 18 }}><h2>Historia e hetimeve</h2></div>
    <div className="tblwrap"><table className="tbl"><tbody>{history.map((h, i) => <tr key={i}><td>{dt(h.reviewed_at)}</td><td>{h.public_name}</td><td className="mono">{h.signal}</td><td>{h.status}</td><td className="small">{h.resolution}</td><td>{h.name}</td></tr>)}</tbody></table></div>
  </>);
}

async function Profit({ sp }: { sp: SP }) {
  const from = sp.from || new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10), to = sp.to || new Date().toISOString().slice(0, 10);
  const by = (['product', 'affiliate', 'campaign', 'day', 'month'] as const).find((x) => x === sp.by) || 'product';
  const rows = await profitRows(from, to);
  const groups = groupProfit(rows, by);
  const lvl = { l1: rows.reduce((s, r) => s + r.comm_l1, 0), l2: rows.reduce((s, r) => s + r.comm_l2, 0), l3: rows.reduce((s, r) => s + r.comm_l3, 0) };
  const robots = await q<{ id: number; slug: string; name: string; price_cents: number } & Partial<Costs>>('SELECT r.id, r.slug, r.name, r.price_cents, c.* FROM robots r LEFT JOIN robot_costs c ON c.robot_id = r.id WHERE r.price_cents > 0 ORDER BY r.sort_order');
  const cfg = await getConfig();
  const simPrice = Math.round(Number(sp.sp || (robots[0]?.price_cents ?? 0) / 100) * 100);
  const simRobot = robots.find((r) => String(r.id) === sp.sr) || robots[0];
  const sc = { ...ZERO, ...Object.fromEntries(Object.entries(simRobot || {}).filter(([k, v]) => k in ZERO && v != null)) } as Costs;
  const rates = { l1: Math.round(Number(sp.s1 ?? cfg.ranks[5].rateBps / 100) * 100), l2: Math.round(Number(sp.s2 ?? cfg.levels.l2.rateBps / 100) * 100), l3: Math.round(Number(sp.s3 ?? cfg.levels.l3.rateBps / 100) * 100) };
  const sim = simulate(simPrice, sc, rates);
  const capOk = rates.l1 + rates.l2 + rates.l3 <= cfg.maxTotalBps;
  const marginOk = !sc.min_margin_bps || sim.marginBps >= sc.min_margin_bps;
  return (<>
    <div className="sect"><h2>Kostot sipas produktit</h2></div>
    <div className="tblwrap"><table className="tbl"><thead><tr><th>Produkti</th><th>Çmimi</th><th>Tarifa %</th><th>Tarifa fikse €</th><th>Instalimi €</th><th>Suporti €</th><th>Licenca €</th><th>Taksa %</th><th>Të tjera €</th><th>Marzhi min. %</th><th></th></tr></thead>
      <tbody>{robots.map((r) => <tr key={r.id}><td>{r.name}</td><td className="mono">{eur(r.price_cents)}</td>
        <td colSpan={9}><form action={saveCosts} className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>{H('robot_id', r.id)}
          {[['fee_pct', (r.processing_fee_bps ?? 0) / 100], ['fee_fixed', (r.processing_fixed_cents ?? 0) / 100], ['install', (r.install_cents ?? 0) / 100], ['support', (r.support_cents ?? 0) / 100], ['license', (r.license_cents ?? 0) / 100], ['tax_pct', (r.tax_bps ?? 0) / 100], ['other', (r.other_cents ?? 0) / 100], ['min_margin', (r.min_margin_bps ?? 0) / 100]].map(([k, v]) =>
            <input key={k as string} name={k as string} defaultValue={String(v)} inputMode="decimal" style={{ width: 82 }} />)}<button className="btn btn-sm">Ruaj</button></form></td></tr>)}</tbody></table></div>
    <div className="sect" style={{ marginTop: 18 }}><h2>Kontributi para shpenzimeve fikse</h2></div>
    <form className="row" style={{ gap: 8, marginBottom: 10 }}><input type="hidden" name="tab" value="profit" /><input type="date" name="from" defaultValue={from} style={{ maxWidth: 170 }} /><input type="date" name="to" defaultValue={to} style={{ maxWidth: 170 }} />
      <select name="by" defaultValue={by} style={{ maxWidth: 180 }}><option value="product">Sipas produktit</option><option value="affiliate">Sipas partnerit</option><option value="campaign">Sipas fushatës</option><option value="day">Sipas ditës</option><option value="month">Sipas muajit</option></select><button className="btn">Shfaq</button></form>
    <p className="small">Pagesa − taksat − tarifat e procesimit − komisionet (pa ato të kthyera) − instalimi − suporti − licenca − të tjera − humbjet reale nga rimbursimet. Sipas nivelit: N1 {eur(lvl.l1)} · N2 {eur(lvl.l2)} · N3 {eur(lvl.l3)}.</p>
    <div className="tblwrap"><table className="tbl"><thead><tr><th>{by}</th><th>Shitje</th><th>Të ardhura</th><th>Komisione</th><th>Rimbursime</th><th>Kontributi</th><th>Marzhi</th></tr></thead>
      <tbody>{groups.map((g) => <tr key={g.key}><td>{g.key}</td><td>{g.n}</td><td className="mono">{eur(g.revenue)}</td><td className="mono">{eur(g.comm)}</td><td className="mono">{eur(g.refund_loss)}</td><td className="mono"><b>{eur(g.contribution)}</b></td><td>{g.revenue ? ((g.contribution / g.revenue) * 100).toFixed(1) + '%' : '—'}</td></tr>)}
        {groups.length === 0 && <tr><td colSpan={7} className="small">Asnjë shitje në periudhë.</td></tr>}</tbody></table></div>
    <div className="sect" style={{ marginTop: 18 }}><h2>Simulatori i komisionit</h2></div>
    <form className="card" style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}><input type="hidden" name="tab" value="profit" />
      <div><label>Produkti (kostot)</label><select name="sr" defaultValue={String(simRobot?.id ?? '')}>{robots.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
      <div><label>Çmimi €</label><input name="sp" defaultValue={(simPrice / 100).toFixed(2)} /></div><div><label>N1 %</label><input name="s1" defaultValue={rates.l1 / 100} /></div>
      <div><label>N2 %</label><input name="s2" defaultValue={rates.l2 / 100} /></div><div><label>N3 %</label><input name="s3" defaultValue={rates.l3 / 100} /></div><div style={{ alignSelf: 'end' }}><button className="btn btn-red">Simulo</button></div></form>
    <div className="card" style={{ marginTop: 10 }}><dl className="kv"><dt>Taksa</dt><dd>{eur(sim.tax)}</dd><dt>Tarifat</dt><dd>{eur(sim.fee)}</dd><dt>Komisionet</dt><dd>{sim.comm.map(eur).join(' + ')} = {eur(sim.comm.reduce((a, b) => a + b, 0))}</dd><dt>Kostot</dt><dd>{eur(sim.costs)}</dd>
      <dt>Kontributi</dt><dd><b>{eur(sim.contribution)}</b> ({(sim.marginBps / 100).toFixed(1)}%)</dd></dl>
      <p><span className={`b ${capOk ? 'b-green' : 'b-red'}`}>{capOk ? 'Brenda kufirit' : `Kalon kufirin ${pct(cfg.maxTotalBps)}`}</span> <span className={`b ${marginOk ? 'b-green' : 'b-red'}`}>{marginOk ? 'Marzhi OK' : `Nën marzhin minimal ${pct(sc.min_margin_bps)}`}</span></p>
      <p className="small">Simulatori nuk ndryshon asgjë. Rregullat publikohen te “Rregullat” dhe refuzohen automatikisht nëse kalojnë kufirin ose marzhin minimal.</p></div>
  </>);
}

async function Settings() {
  const cfg = await getConfig();
  const robots = await q<{ slug: string; name: string }>('SELECT slug, name FROM robots WHERE price_cents > 0 ORDER BY sort_order');
  const camps = await q<{ id: number; name: string; robot_slug: string | null; bonus_bps: number; starts_at: string; ends_at: string; active: boolean }>('SELECT * FROM aff_campaigns ORDER BY created_at DESC LIMIT 30');
  const hist = await configHistory();
  const n = (name: string, v: number | string, w = 90) => <input name={name} defaultValue={String(v)} inputMode="decimal" style={{ width: w }} required />;
  const cb = (name: string, on: boolean, label: string) => <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 500 }}><input type="checkbox" name={name} defaultChecked={on} style={{ width: 18, minHeight: 18 }} />{label}</label>;
  return (<>
    <form action={publishSettings} className="card" style={{ display: 'grid', gap: 16 }}>
      <div className="alert" style={{ margin: 0 }}>Çdo publikim krijon një version të ri që vlen vetëm për shitjet e ardhshme; komisionet e fituara nuk ndryshojnë kurrë. Nivelet 2 dhe 3 mbaji të çaktivizuara derisa të keni miratimin ligjor dhe të ofruesit të pagesave. Kufiri absolut: {pct(HARD_CAP_BPS)}.</div>
      <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>{cb('programEnabled', cfg.programEnabled, 'Programi aktiv')}{cb('l1_enabled', cfg.levels.l1.enabled, 'Niveli 1')}{cb('l2_enabled', cfg.levels.l2.enabled, 'Niveli 2')}{cb('l3_enabled', cfg.levels.l3.enabled, 'Niveli 3')}{cb('leaderboardEnabled', cfg.leaderboardEnabled, 'Renditja publike')}</div>
      <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
        <div><label>N2 %</label>{n('l2_rate', cfg.levels.l2.rateBps / 100)}</div><div><label>N3 %</label>{n('l3_rate', cfg.levels.l3.rateBps / 100)}</div><div><label>Kufiri total %</label>{n('max_total', cfg.maxTotalBps / 100)}</div>
        <div><label>Pjesa jo-komisionueshme (TVSH) %</label>{n('tax', cfg.taxBps / 100)}</div><div><label>Atribuimi (ditë)</label>{n('attributionDays', cfg.attributionDays)}</div><div><label>Pritje shtesë (ditë, mbi afatin 72h)</label>{n('pendingDays', cfg.pendingDays)}</div>
        <div><label>Rezerva %</label>{n('reserve', cfg.reserveBps / 100)}</div><div><label>Rezerva (ditë nga pagesa)</label>{n('reserveDays', cfg.reserveDays)}</div><div><label>Tërheqja min. €</label>{n('minWithdrawal', cfg.minWithdrawalCents / 100)}</div>
        <div><label>Dita e pagesave (0=Die … 5=Pre)</label>{n('payoutWeekday', cfg.payoutWeekday)}</div><div><label>Periudha e kualifikimit (ditë)</label>{n('qualificationDays', cfg.qualificationDays)}</div></div>
      <div><b>Rangjet</b> <span className="small">(partnerë direktë të kualifikuar OSE shitje personale në periudhën e kualifikimit)</span>
        <table className="tbl"><thead><tr><th>Rangu</th><th>Partnerë të kualifikuar</th><th>Shitje personale</th><th>Komisioni direkt %</th></tr></thead>
          <tbody>{RANKS.map((r) => { const x = cfg.ranks.find((y) => y.rank === r)!; return <tr key={r}><td><RankBadge rank={r} /></td><td>{n(`r_${r}_q`, x.minQualified)}</td><td>{n(`r_${r}_p`, x.minPersonalSales)}</td><td>{n(`r_${r}_rate`, x.rateBps / 100)}</td></tr>; })}</tbody></table></div>
      <div><b>Rregulla sipas produktit</b>
        <table className="tbl"><thead><tr><th>Produkti</th><th>N1 % (bosh = sipas rangut)</th><th>Blerje të përsëritura</th><th>Përjashto</th></tr></thead>
          <tbody>{robots.map((r) => { const p = cfg.products[r.slug]; return <tr key={r.slug}><td>{r.name}<input type="hidden" name="product_slug" value={r.slug} /></td>
            <td><input name={`p_${r.slug}_override`} defaultValue={p?.l1OverrideBps != null ? String(p.l1OverrideBps / 100) : ''} style={{ width: 90 }} /></td>
            <td><input type="checkbox" name={`p_${r.slug}_repeat`} defaultChecked={!!p?.repeatEligible} style={{ width: 18, minHeight: 18 }} /></td><td><input type="checkbox" name={`p_${r.slug}_excluded`} defaultChecked={!!p?.excluded} style={{ width: 18, minHeight: 18 }} /></td></tr>; })}</tbody></table></div>
      <div className="row" style={{ gap: 8 }}><input name="reason" placeholder="Arsyeja e ndryshimit (e detyrueshme, regjistrohet)" required minLength={5} style={{ flex: 1 }} /><button className="btn btn-red">Publiko rregullat</button></div>
    </form>
    <div className="sect" style={{ marginTop: 18 }}><h2>Fushata promocionale (bonus mbi N1, brenda kufirit)</h2></div>
    <form action={saveCampaign} className="card row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
      <div><label>Emri</label><input name="name" required /></div><div><label>Produkti</label><select name="robot_slug"><option value="">Të gjithë</option>{robots.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}</select></div>
      <div><label>Bonus %</label><input name="bonus" defaultValue="1" style={{ width: 80 }} /></div><div><label>Nga</label><input type="datetime-local" name="starts" required /></div><div><label>Deri</label><input type="datetime-local" name="ends" required /></div><button className="btn">Shto</button></form>
    <div className="tblwrap" style={{ marginTop: 8 }}><table className="tbl"><tbody>{camps.map((c) => <tr key={c.id}><td>{c.name}</td><td>{c.robot_slug || 'të gjithë'}</td><td>+{pct(c.bonus_bps)}</td><td>{dt(c.starts_at)} → {dt(c.ends_at)}</td><td>{c.active ? 'aktive' : 'joaktive'}</td><td><form action={toggleCampaign}>{H('id', c.id)}<button className="btn btn-sm">{c.active ? 'Çaktivizo' : 'Aktivizo'}</button></form></td></tr>)}</tbody></table></div>
    <div className="sect" style={{ marginTop: 18 }}><h2>Historia e versioneve</h2></div>
    <div className="tblwrap"><table className="tbl"><tbody>{hist.map((h) => <tr key={h.id}><td>v{h.id}</td><td>{dt(h.created_at)}</td><td>{h.name}</td><td className="small">{h.reason}</td></tr>)}{hist.length === 0 && <tr><td className="small">Rregullat e paracaktuara (asnjë publikim ende).</td></tr>}</tbody></table></div>
  </>);
}

async function Materials() {
  const rows = await q<{ id: number; kind: string; title: string; lang: string; active: boolean; url: string | null }>('SELECT id, kind, title, lang, active, url FROM aff_materials ORDER BY sort_order, id');
  return (<>
    <p className="small">Derisa të shtoni materiale, partnerët shohin paketën zyrtare të paracaktuar (logo, imazhe robotësh, tekste për Telegram, deklarata dhe paralajmërime rreziku). Përdorni {'{LINK}'} në tekst për linkun personal të partnerit.</p>
    <form action={saveMaterial} className="card" style={{ display: 'grid', gap: 8 }}>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><select name="kind" style={{ maxWidth: 180 }}>{['IMAGE', 'LOGO', 'VIDEO', 'STORY', 'TEXT', 'DESCRIPTION', 'PERFORMANCE', 'DISCLOSURE', 'DISCLAIMER'].map((k) => <option key={k}>{k}</option>)}</select>
        <select name="lang" style={{ maxWidth: 120 }}><option value="en">EN</option><option value="sq">SQ</option><option value="all">Të gjitha</option></select><input name="title" placeholder="Titulli" required style={{ flex: 1 }} /></div>
      <input name="url" placeholder="URL e skedarit (/img/... ose https://...)" /><textarea name="body" rows={4} placeholder="Teksti (opsional)" /><button className="btn" style={{ justifySelf: 'start' }}>Shto materialin</button></form>
    <div className="tblwrap" style={{ marginTop: 10 }}><table className="tbl"><tbody>{rows.map((m) => <tr key={m.id}><td>{m.kind}</td><td>{m.title}</td><td>{m.lang}</td><td className="small">{m.url}</td><td>{m.active ? 'aktiv' : 'fshehur'}</td><td><form action={toggleMaterial}>{H('id', m.id)}<button className="btn btn-sm">{m.active ? 'Fshih' : 'Shfaq'}</button></form></td></tr>)}</tbody></table></div>
  </>);
}

async function Audit() {
  const rows = await q<{ created_at: string; action: string; detail: unknown; public_name: string | null; name: string | null; actor_affiliate: number | null }>(
    `SELECT l.created_at, l.action, l.detail, a.public_name, u.name, l.actor_affiliate FROM aff_audit l LEFT JOIN affiliates a ON a.id = l.affiliate_id LEFT JOIN users u ON u.id = l.actor_user ORDER BY l.id DESC LIMIT 300`);
  return (<div className="tblwrap"><table className="tbl"><thead><tr><th>Data</th><th>Veprimi</th><th>Partneri</th><th>Nga</th><th>Detaje</th></tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i}><td style={{ whiteSpace: 'nowrap' }}>{dt(r.created_at)}</td><td className="mono">{r.action}</td><td>{r.public_name || '—'}</td><td>{r.name || (r.actor_affiliate ? 'partneri' : 'sistemi')}</td><td className="small mono" style={{ maxWidth: 480, overflowWrap: 'anywhere' }}>{(typeof r.detail === 'string' ? r.detail : JSON.stringify(r.detail))}</td></tr>)}</tbody></table></div>);
}
