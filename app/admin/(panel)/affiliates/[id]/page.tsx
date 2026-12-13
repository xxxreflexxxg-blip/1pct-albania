import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireOwner } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { open } from '@/lib/crypto-box';
import { balances, qualification, riskBand, audit } from '@/lib/aff/engine';
import { RankBadge } from '@/components/aff/rank';
import { correctSponsor, kycDecision, liftPayoutHold, manualFlag, reviewFlag, setAffStatus } from '../actions';

export const dynamic = 'force-dynamic';
const eur = (c: number) => (c < 0 ? '−' : '') + '€' + (Math.abs(c) / 100).toLocaleString('de-DE', { minimumFractionDigits: 2 });
const dt = (v: string | null) => (v ? new Date(v).toLocaleString('sq-AL', { timeZone: 'Asia/Dubai' }) : '—');
const H = (n: string, v: string | number) => <input type="hidden" name={n} value={v} />;

export default async function AffProfile(props: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string; reveal?: string }> }) {
  const s = await requireOwner();
  const { id } = await props.params; const sp = await props.searchParams;
  const a = await one<Record<string, any>>(`SELECT a.*, c.email, c.name AS customer_name, c.email_verified_at, s.public_name AS sponsor_name FROM affiliates a JOIN customers c ON c.id = a.customer_id LEFT JOIN affiliates s ON s.id = a.sponsor_id WHERE a.id = $1`, [Number(id)]);
  if (!a) notFound();
  const [b, qual] = await Promise.all([balances(a.id), qualification(a.id)]);
  const invited = await q<{ id: number; public_name: string; status: string; created_at: string }>('SELECT id, public_name, status, created_at FROM affiliates WHERE sponsor_id = $1 ORDER BY created_at DESC LIMIT 200', [a.id]);
  const upline = await q<{ id: number; public_name: string; lvl: number }>(`WITH RECURSIVE u AS (SELECT sponsor_id AS id, 1 AS lvl FROM affiliates WHERE id = $1 UNION ALL SELECT x.sponsor_id, u.lvl + 1 FROM affiliates x JOIN u ON x.id = u.id WHERE u.lvl < 10 AND x.sponsor_id IS NOT NULL)
     SELECT a.id, a.public_name, u.lvl FROM u JOIN affiliates a ON a.id = u.id ORDER BY u.lvl`, [a.id]);
  const comms = await q<{ public_id: string; number: number; level: number; amount_cents: number; status: string; sale_at: string }>(`SELECT c.public_id, o.number, c.level, c.amount_cents, c.status, c.sale_at FROM aff_commissions c JOIN orders o ON o.id = c.order_id WHERE c.affiliate_id = $1 ORDER BY c.sale_at DESC LIMIT 100`, [a.id]);
  const flags = await q<{ id: number; signal: string; points: number; status: string; evidence: unknown; resolution: string | null; created_at: string }>('SELECT id, signal, points, status, evidence, resolution, created_at FROM aff_risk_flags WHERE affiliate_id = $1 ORDER BY created_at DESC', [a.id]);
  const docs = await q<{ id: number; mime: string; created_at: string }>('SELECT id, mime, created_at FROM aff_kyc_docs WHERE affiliate_id = $1 ORDER BY created_at DESC', [a.id]);
  const ranks = await q<{ from_rank: string | null; to_rank: string; basis: string; created_at: string }>('SELECT from_rank, to_rank, basis, created_at FROM aff_rank_history WHERE affiliate_id = $1 ORDER BY created_at DESC LIMIT 20', [a.id]);
  const logs = await q<{ action: string; detail: unknown; created_at: string }>('SELECT action, detail, created_at FROM aff_audit WHERE affiliate_id = $1 ORDER BY id DESC LIMIT 50', [a.id]);
  let revealed: string | null = null;
  if (sp.reveal) {
    const w = await one<{ destination_enc: string }>('SELECT destination_enc FROM aff_withdrawals WHERE id = $1 AND affiliate_id = $2', [Number(sp.reveal), a.id]);
    if (w) { revealed = open(w.destination_enc); await audit('PAYOUT_DESTINATION_VIEWED', { withdrawal: Number(sp.reveal) }, { affiliateId: a.id, userId: s.uid }); }
  }
  return (<>
    <div className="top"><div><Link href="/admin/affiliates?tab=list" className="small">← Partnerët</Link><h1 style={{ marginTop: 6 }}>{a.public_name}</h1>
      <div className="row" style={{ gap: 8, marginTop: 8 }}><RankBadge rank={a.rank} /><span className="b b-gray mono">{a.code}</span><span className={`b ${a.status === 'ACTIVE' ? 'b-green' : a.status === 'SUSPENDED' ? 'b-red' : 'b-gold'}`}>{a.status}</span>
        <span className={`b ${a.risk_score >= 50 ? 'b-red' : a.risk_score >= 25 ? 'b-gold' : 'b-gray'}`}>Rrezik {a.risk_score} · {riskBand(a.risk_score)}</span></div></div></div>
    {sp.ok && <div className="ok">U ruajt.</div>}{sp.err && <div className="alert">Gabim: {({ reason: 'Shkruaj arsyen.', self: 'Partneri nuk mund të jetë sponsor i vetes.', cycle: 'Ky ndryshim do të krijonte marrëdhënie rrethore.', nosponsor: 'Sponsori nuk ekziston.' } as Record<string, string>)[sp.err] || sp.err}</div>}
    {revealed && <div className="ok">Destinacioni i plotë (shikimi u regjistrua): <span className="mono" style={{ userSelect: 'all' }}>{revealed}</span></div>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 14 }}>
      <div className="card"><h2 style={{ fontSize: 16, marginBottom: 10 }}>Profili</h2><dl className="kv">
        <dt>Klienti</dt><dd>{a.customer_name} · {a.email} {a.email_verified_at ? '✓' : '(pa verifikuar)'}</dd><dt>Sponsori</dt><dd>{a.sponsor_id ? <Link href={`/admin/affiliates/${a.sponsor_id}`}>{a.sponsor_name}</Link> : '—'} {a.sponsor_source ? <span className="small">({a.sponsor_source})</span> : null}</dd>
        <dt>Linja lart</dt><dd className="small">{upline.length ? upline.map((u) => `N${u.lvl}: ${u.public_name}`).join(' → ') : '—'}</dd>
        <dt>Kushtet</dt><dd>{a.terms_version} · {dt(a.terms_accepted_at)}</dd><dt>2FA</dt><dd>{a.totp_enabled_at ? 'aktiv' : 'jo'}</dd>
        <dt>Pagesa</dt><dd>{a.payout_masked || '—'}{a.payout_hold_until && new Date(a.payout_hold_until) > new Date() ? ` · pritje deri ${dt(a.payout_hold_until)}` : ''}</dd><dt>Regjistruar</dt><dd>{dt(a.created_at)}</dd></dl>
        {a.payout_hold_until && new Date(a.payout_hold_until) > new Date() && <form action={liftPayoutHold} className="row" style={{ gap: 6, marginTop: 10 }}>{H('id', a.id)}<input name="reason" placeholder="Si u konfirmua ndryshimi (min. 10 shkronja)" required minLength={10} style={{ flex: 1 }} /><button className="btn btn-sm">Hiq pritjen 72h</button></form>}</div>
      <div className="card"><h2 style={{ fontSize: 16, marginBottom: 10 }}>Bilancet</h2><dl className="kv">{Object.entries(b).flatMap(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={k + 'v'} className="mono">{eur(v)}</dd>])}</dl>
        <h2 style={{ fontSize: 16, margin: '14px 0 8px' }}>Kualifikimi</h2><p className="small">Të ftuar {qual.invited} · të kualifikuar {qual.qualified} · aktivë {qual.active} · shitje personale (90 ditë) {qual.personalSales}</p></div>
      <div className="card"><h2 style={{ fontSize: 16, marginBottom: 10 }}>Statusi</h2>
        <form action={setAffStatus} style={{ display: 'grid', gap: 8 }}>{H('id', a.id)}<select name="status" defaultValue={a.status}><option value="ACTIVE">Aktiv</option><option value="UNDER_REVIEW">Në shqyrtim</option><option value="SUSPENDED">Pezulluar</option></select>
          <input name="reason" placeholder="Arsyeja (regjistrohet)" required minLength={5} /><button className="btn btn-sm" style={{ justifySelf: 'start' }}>Ruaj statusin</button></form>
        <h2 style={{ fontSize: 16, margin: '14px 0 8px' }}>Shto hetim manual</h2>
        <form action={manualFlag} className="row" style={{ gap: 6 }}>{H('id', a.id)}<input name="points" defaultValue="25" style={{ width: 70 }} /><input name="reason" placeholder="Provat / arsyeja" required style={{ flex: 1 }} /><button className="btn btn-sm">Shto</button></form></div>
      <div className="card"><h2 style={{ fontSize: 16, marginBottom: 10 }}>Verifikimi i identitetit · {a.kyc_status}</h2>
        {docs.map((d) => <p key={d.id} className="small"><a href={`/admin/affiliates/kyc/${d.id}`} target="_blank">Dokumenti {d.mime} · {dt(d.created_at)}</a></p>)}{docs.length === 0 && <p className="small">Asnjë dokument.</p>}
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><form action={kycDecision} className="row" style={{ gap: 6 }}>{H('id', a.id)}<input name="reason" placeholder="Shënim (i detyrueshëm për refuzim)" style={{ flex: 1 }} />{H('decision', 'VERIFIED')}<button className="btn btn-sm btn-red">Verifiko</button></form><form action={kycDecision} className="row" style={{ gap: 6 }}>{H('id', a.id)}<input name="reason" placeholder="Shënim (i detyrueshëm për refuzim)" style={{ flex: 1 }} />{H('decision', 'REJECTED')}<button className="btn btn-sm">Refuzo</button></form></div>
        <h2 style={{ fontSize: 16, margin: '14px 0 8px' }}>Korrigjim sponsori</h2>
        <form action={correctSponsor} style={{ display: 'grid', gap: 6 }}>{H('id', a.id)}<input name="sponsor" placeholder="ID e sponsorit të ri (bosh = pa sponsor)" inputMode="numeric" /><input name="reason" placeholder="Arsyeja e dokumentuar (min. 10 shkronja)" required minLength={10} />
          <button className="btn btn-sm" style={{ justifySelf: 'start' }}>Korrigjo (vetëm për të ardhmen)</button></form></div>
    </div>
    <div className="sect" style={{ marginTop: 18 }}><h2>Sinjalet e rrezikut</h2></div>
    <div className="tblwrap"><table className="tbl"><tbody>{flags.map((f) => <tr key={f.id}><td>{dt(f.created_at)}</td><td className="mono">{f.signal}</td><td>+{f.points}</td><td>{f.status}</td><td className="small mono" style={{ maxWidth: 300, overflowWrap: 'anywhere' }}>{(typeof f.evidence === 'string' ? f.evidence : JSON.stringify(f.evidence))}</td><td className="small">{f.resolution}</td>
      <td>{f.status === 'OPEN' && <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><form action={reviewFlag} className="row" style={{ gap: 6 }}>{H('id', f.id)}{H('back', `/admin/affiliates/${a.id}`)}<input name="reason" placeholder="Zgjidhja" required />{H('decision', 'CONFIRMED')}<button className="btn btn-sm">Konfirmo</button></form><form action={reviewFlag} className="row" style={{ gap: 6 }}>{H('id', f.id)}{H('back', `/admin/affiliates/${a.id}`)}<input name="reason" placeholder="Zgjidhja" required />{H('decision', 'DISMISSED')}<button className="btn btn-sm">Hidh poshtë</button></form></div>}</td></tr>)}
      {flags.length === 0 && <tr><td className="small">Asnjë sinjal.</td></tr>}</tbody></table></div>
    <div className="sect" style={{ marginTop: 18 }}><h2>Të ftuarit direktë ({invited.length})</h2></div>
    <div className="tblwrap"><table className="tbl"><tbody>{invited.map((x) => <tr key={x.id}><td><Link href={`/admin/affiliates/${x.id}`}>{x.public_name}</Link></td><td>{x.status}</td><td>{dt(x.created_at)}</td></tr>)}</tbody></table></div>
    <div className="sect" style={{ marginTop: 18 }}><h2>Komisionet</h2></div>
    <div className="tblwrap"><table className="tbl"><tbody>{comms.map((c) => <tr key={c.public_id}><td className="mono">{c.public_id}</td><td>#GG-{c.number}</td><td>N{c.level}</td><td className="mono">{eur(c.amount_cents)}</td><td>{c.status}</td><td>{dt(c.sale_at)}</td></tr>)}</tbody></table></div>
    <div className="sect" style={{ marginTop: 18 }}><h2>Rangjet dhe auditimi</h2></div>
    <div className="tblwrap"><table className="tbl"><tbody>{ranks.map((r, i) => <tr key={'r' + i}><td>{dt(r.created_at)}</td><td>{r.from_rank || '—'} → {r.to_rank}</td><td className="small">{r.basis}</td></tr>)}
      {logs.map((l, i) => <tr key={'l' + i}><td>{dt(l.created_at)}</td><td className="mono">{l.action}</td><td className="small mono">{(typeof l.detail === 'string' ? l.detail : JSON.stringify(l.detail))}</td></tr>)}</tbody></table></div>
  </>);
}
