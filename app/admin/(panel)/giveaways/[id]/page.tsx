import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireOwner } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { dtDubai } from '@/lib/format';
import { eligibleCount, G_COLS, json, money, phaseOf, prizesOf, ticketStr, totalWinners, type DrawRow, type Giveaway } from '@/lib/giveaways';
import { emailEnabled } from '@/lib/terms-notify';
import { CopyButton } from '@/components/aff/client';
import { disqualifyEntry, launchGiveaway, pickWinner, redrawWinner, reinstateEntry, setClaim, setGiveawayStatus, togglePublish } from '../actions';
import { DrawButton, RedrawForm, SubmitOnce } from '../client';
import { GiveawayForm, humanStatus } from '../form';

const SITE = 'https://www.oneggbot.com';
const OK: Record<string, string> = { launched: '🚀 Giveaway është live: shihet te /giveaways dhe pranon pjesëmarrës.', created: 'Giveaway u krijua si draft. Shto foton, publikoje dhe aktivizoje.', saved: 'Ndryshimet u ruajtën.', status: 'Statusi u ndryshua.', published: 'Giveaway u publikua: shihet te /giveaways.', unpublished: 'Giveaway u fsheh nga faqja publike.', dq: 'Pjesëmarrësi u skualifikua.', reinstated: 'Pjesëmarrësi u rikthye.', claim: 'Statusi i çmimit u ruajt.' };
const ERR: Record<string, string> = { state: 'Ky veprim nuk lejohet në gjendjen aktuale.', reason: 'Shkruaj arsyen e skualifikimit (të paktën 5 shkronja).', winnerdq: 'Ky është fituesi. Për ta skualifikuar përdor “Short i ri” te karta e fituesit (ruhet historia).', frozen: 'Pas shortit lista është e ngrirë: pjesëmarrësit nuk rikthehen.', draw_EMPTY: 'Nuk ka asnjë pjesëmarrës të vlefshëm. Shorti nuk u bë dhe asgjë nuk ndryshoi.', draw_DRAFT: 'Giveaway është draft: aktivizoje fillimisht.', draw_ARCHIVED: 'Giveaway është i arkivuar.', draw_NOT_FOUND: 'Giveaway nuk u gjet.' };
const ENTRY_UI: Record<string, [string, string]> = { ACTIVE: ['Aktiv', 'b-green'], PENDING_VERIFICATION: ['Pa konfirmuar email', 'b-gold'], DISQUALIFIED: ['Skualifikuar', 'b-red'] };
const FLAG_UI: Record<string, string> = { DISPOSABLE_EMAIL: 'Email i përkohshëm', EMAIL_ALIAS: 'Email alias (+ / pika)', FAST_FORM: 'Formular shumë i shpejtë', AUTOMATION_UA: 'Shfletues automatik', HONEYPOT: 'Kurth për bot', SHARED_IP: 'I njëjti rrjet', BURST: 'Shumë regjistrime njëherësh' };
const ACTION_UI: Record<string, string> = { CREATE: 'Krijuar', EDIT: 'Ndryshuar', BANNER: 'Foto e re', STATUS: 'Statusi', PUBLISH: 'Publikuar', UNPUBLISH: 'Fshehur', DISQUALIFY: 'Skualifikim', REINSTATE: 'Rikthim', DRAW: 'Short', DRAW_VOID: 'Short i anuluar', PRIZE_CLAIMED: 'Çmimi u mor', PRIZE_DELIVERED: 'Çmimi u dorëzua', EXPORT_CSV: 'Eksport CSV', ENTRY_FLAGGED: 'Sinjal dyshimi' };
const H = (n: string, v: string | number) => <input type="hidden" name={n} value={v} />;

type Entry = { id: number; ticket: number; full_name: string; email: string; telegram: string; status: string; created_at: string; verified_at: string | null; risk_score: number; risk_flags: string[]; disqualify_reason: string | null; same_net: number; won: string | null };

export default async function GiveawayAdmin(props: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string; msg?: string; q?: string; f?: string; p?: string }> }) {
  await requireOwner();
  const id = Number((await props.params).id);
  const sp = await props.searchParams;
  const g = Number.isInteger(id) ? await one<Giveaway>(`SELECT ${G_COLS} FROM giveaways g WHERE g.id = $1`, [id]) : null;
  if (!g) notFound();
  const ph = phaseOf(g);
  const url = `${SITE}/giveaways/${g.slug}`;

  const counts = (await one<Record<string, number>>(`SELECT count(*)::int AS total, count(*) FILTER (WHERE status = 'ACTIVE')::int AS active, count(*) FILTER (WHERE status = 'PENDING_VERIFICATION')::int AS pending,
      count(*) FILTER (WHERE status = 'DISQUALIFIED')::int AS dq, count(*) FILTER (WHERE risk_score > 0 AND status <> 'DISQUALIFIED')::int AS flagged FROM giveaway_entries WHERE giveaway_id = $1`, [id]))!;
  const eligible = await eligibleCount(id);
  const draws = await q<DrawRow & { full_name: string; email: string; telegram: string; reg_at: string; prize: string | null; drawn_by_name: string | null; voided_by_name: string | null }>(
    `SELECT d.*, e.full_name, e.email, e.telegram, e.created_at AS reg_at, p.name AS prize, u.name AS drawn_by_name, v.name AS voided_by_name FROM giveaway_draws d JOIN giveaway_entries e ON e.id = d.entry_id
     LEFT JOIN giveaway_prizes p ON p.id = d.prize_id LEFT JOIN users u ON u.id = d.drawn_by LEFT JOIN users v ON v.id = d.voided_by WHERE d.giveaway_id = $1 ORDER BY d.round DESC, d.slot`, [id]);
  const winners = draws.filter((d) => d.status === 'WINNER').sort((a, b) => a.slot - b.slot);
  const winner = winners[0];
  const prizes = await prizesOf(id);
  const nWin = totalWinners(prizes);

  // pjesëmarrësit: kërkim + filtër + faqe
  const f = sp.f || 'all', term = (sp.q || '').trim().slice(0, 100), page = Math.max(1, Number(sp.p) || 1), per = 100;
  const cond: string[] = ['e.giveaway_id = $1'];
  const params: unknown[] = [id];
  if (f === 'active') cond.push(`e.status = 'ACTIVE'`);
  if (f === 'pending') cond.push(`e.status = 'PENDING_VERIFICATION'`);
  if (f === 'dq') cond.push(`e.status = 'DISQUALIFIED'`);
  if (f === 'flagged') cond.push(`e.risk_score > 0 AND e.status <> 'DISQUALIFIED'`);
  if (term) {
    const t = term.replace(/^#/, '');
    if (/^\d{1,7}$/.test(t)) { params.push(Number(t)); cond.push(`e.ticket = $${params.length}`); }
    else { params.push('%' + term.replace(/[%_\\]/g, (m) => '\\' + m).toLowerCase() + '%'); cond.push(`(lower(e.full_name) LIKE $${params.length} OR lower(e.email) LIKE $${params.length} OR lower(e.telegram) LIKE $${params.length})`); }
  }
  const filtered = (await one<{ n: number }>(`SELECT count(*)::int AS n FROM giveaway_entries e WHERE ${cond.join(' AND ')}`, params))!.n;
  const entries = await q<Entry>(`SELECT e.id, e.ticket, e.full_name, e.email, e.telegram, e.status, e.created_at, e.verified_at, e.risk_score, e.risk_flags, e.disqualify_reason,
      (SELECT count(*) FROM giveaway_entries x WHERE x.giveaway_id = e.giveaway_id AND x.ip_hash = e.ip_hash)::int AS same_net,
      (SELECT d.status FROM giveaway_draws d WHERE d.entry_id = e.id ORDER BY d.round DESC LIMIT 1) AS won
     FROM giveaway_entries e WHERE ${cond.join(' AND ')} ORDER BY e.ticket DESC LIMIT ${per} OFFSET ${(page - 1) * per}`, params)
    .then((rs) => rs.map((e) => ({ ...e, risk_flags: json<string[]>(e.risk_flags, []) })));
  const log = await q<{ action: string; detail: Record<string, unknown>; created_at: string; user_name: string | null; ticket: number | null }>(
    `SELECT a.action, a.detail, a.created_at, u.name AS user_name, e.ticket FROM giveaway_audit a LEFT JOIN users u ON u.id = a.user_id LEFT JOIN giveaway_entries e ON e.id = a.entry_id
     WHERE a.giveaway_id = $1 AND a.action <> 'ENTRY_FLAGGED' ORDER BY a.created_at DESC LIMIT 60`, [id])
    .then((rs) => rs.map((a) => ({ ...a, detail: json<Record<string, unknown>>(a.detail, {}) })));

  const [sl, sc] = humanStatus(g, ph);
  const link = (o: Record<string, string | number>) => `/admin/giveaways/${id}?${new URLSearchParams({ f, ...(term ? { q: term } : {}), ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)])) })}#participants`;
  const act = (a: string, label: string, cls = 'btn btn-sm', confirmText?: string) => <form action={setGiveawayStatus}>{H('id', id)}{H('act', a)}<SubmitOnce className={cls} confirmText={confirmText}>{label}</SubmitOnce></form>;
  const claimDue = winner ? new Date(new Date(winner.drawn_at).getTime() + g.claim_days * 86400_000) : null;
  const winnersText = `Fituesit — ${g.title}\n` + winners.map((w) => `${w.prize}: ${w.full_name} · ${w.telegram} · ${w.email} · ${ticketStr(w.ticket)}`).join('\n');

  return (<>
    <div className="top">
      <div><Link href="/admin/giveaways" className="small gw-back">← Giveaways</Link><h1>{g.title}</h1>
        <div className="row" style={{ marginTop: 8 }}><span className={`b ${sc}`}>{sl}</span><span className="small">🏆 {g.prize_name}{g.prize_value_cents ? ` · ${money(g.prize_value_cents, g.currency)}` : ''}</span></div></div>
      <div className="row">
        <CopyButton text={url} label="🔗 Kopjo linkun" done="U kopjua" />
        {g.published && g.status !== 'DRAFT' && <a className="btn btn-sm" href={`/giveaways/${g.slug}`} target="_blank" rel="noreferrer">Shiko faqen ↗</a>}
      </div>
    </div>
    {sp.ok && OK[sp.ok] && <div className="ok">{OK[sp.ok]}</div>}
    {sp.err && ERR[sp.err] && <div className="alert">{ERR[sp.err]}</div>}
    {sp.msg && <div className="alert">{sp.msg}</div>}
    {g.require_email_verification && !emailEnabled() && <div className="alert">Konfirmimi i email-it është aktiv, por dërgimi i email-it nuk është konfiguruar.</div>}

    {/* HAPI AKTUAL: një kartë, një veprim kryesor */}
    <div className="card" id="winner" style={{ display: 'grid', gap: 14 }}>
      {g.status === 'DRAFT' && (<>
        <h2 style={{ fontSize: 20 }}>Gati për t’u nisur?</h2>
        <p className="small" style={{ margin: 0 }}>Giveaway është draft: nuk shihet nga askush. Kur e nis, del te /giveaways dhe pranon pjesëmarrës.</p>
        <form action={launchGiveaway}>{H('id', id)}<SubmitOnce className="btn btn-red">🚀 Nis giveaway-n</SubmitOnce></form>
      </>)}

      {['ACTIVE', 'PAUSED', 'CLOSED'].includes(g.status) && (<>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div><div className="small">Pjesëmarrës në short</div><div style={{ font: '800 40px Sora', lineHeight: 1.1 }}>{eligible.toLocaleString('en')}</div></div>
          <div className="small" style={{ textAlign: 'right' }}>{ph === 'OPEN' ? (g.ends_at ? <>Mbyllet {dtDubai(g.ends_at)}</> : 'Pa datë mbarimi: e mbyll ti me short') : ph === 'UPCOMING' ? <>Hapet {dtDubai(g.starts_at)}</> : g.status === 'PAUSED' ? 'Regjistrimet në pauzë' : 'Regjistrimet mbyllur'}</div>
        </div>
        {!g.published && <form action={launchGiveaway} className="row">{H('id', id)}<span className="small">Nuk shihet në faqe.</span><SubmitOnce className="btn btn-sm btn-red">Shfaqe në faqe</SubmitOnce></form>}
        <div className="small">Dhuratat: <b style={{ color: 'var(--text)' }}>{prizes.map((p) => (p.quantity > 1 ? `${p.quantity}× ${p.name}` : p.name)).join(' · ')}</b>{nWin > 1 ? ` (${nWin} fitues)` : ''}</div>
        <DrawButton id={id} eligible={eligible} winners={nWin} action={pickWinner} />
        <div className="row">
          {g.status === 'ACTIVE' && act('pause', '⏸ Pauzo regjistrimet')}
          {g.status === 'PAUSED' && act('resume', '▶ Rifillo regjistrimet', 'btn btn-sm btn-red')}
          <span className="small">Shorti mbyll regjistrimet dhe zgjedh fituesin në mënyrë të rastësishme, me të njëjtin shans për çdo biletë.</span>
        </div>
      </>)}

      {winner && (<div className="gw-win-card" style={{ margin: -20, padding: 22, borderRadius: 20 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 20 }}>🏆 {winners.length > 1 ? `Fituesit (${winners.length})` : 'Fituesi'}</h2>
          <div className="row"><a className="btn btn-sm" href={`/admin/giveaways/${id}/live`}>▶ Shorti live</a><CopyButton text={winnersText} label="Kopjo listën" done="U kopjua" /></div></div>
        <p className="small" style={{ margin: '6px 0 0' }}>Shorti {dtDubai(winner.drawn_at)} nga {winner.eligible_count.toLocaleString('en')} pjesëmarrës · dhuratat merren deri më {dtDubai(claimDue)}</p>
        <div style={{ display: 'grid', gap: 10, marginTop: 14 }} data-winners>
          {winners.map((w) => (
            <div key={w.id} style={{ padding: 14, borderRadius: 16, background: '#0B0F15', border: '1px solid var(--line2)' }} data-winner={w.slot}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div><div className="small" style={{ color: 'var(--gold)', fontWeight: 600 }}>🎁 {w.prize}</div>
                  <div style={{ font: '700 19px Sora' }}>{w.full_name} <span className="mono small" style={{ color: 'var(--gold)' }}>{ticketStr(w.ticket)}</span></div>
                  <div className="mono small">{w.telegram} · {w.email}</div></div>
                <span className={`b ${w.claim_status === 'DELIVERED' ? 'b-green' : w.claim_status === 'CLAIMED' ? 'b-blue' : 'b-gold'}`}>{w.claim_status === 'DELIVERED' ? 'U dorëzua' : w.claim_status === 'CLAIMED' ? 'E mori' : 'Pa marrë ende'}</span>
              </div>
              <div className="row" style={{ marginTop: 10 }}>
                <a className="btn btn-sm btn-red" href={`https://t.me/${w.telegram.replace(/^@/, '')}`} target="_blank" rel="noreferrer">✈ Telegram</a>
                {w.claim_status === 'UNCLAIMED' && <form action={setClaim}>{H('id', id)}{H('slot', w.slot)}{H('to', 'CLAIMED')}<SubmitOnce>✓ E mori dhuratën</SubmitOnce></form>}
                {w.claim_status === 'CLAIMED' && <form action={setClaim}>{H('id', id)}{H('slot', w.slot)}{H('to', 'DELIVERED')}<SubmitOnce>✓ U dorëzua</SubmitOnce></form>}
                {w.claim_status !== 'DELIVERED' && <details><summary className="small" style={{ cursor: 'pointer', padding: '8px 4px', display: 'flex', alignItems: 'center' }}>Short i ri për këtë dhuratë</summary>
                  <RedrawForm id={id} slot={w.slot} claimDays={g.claim_days} eligible={eligible} action={redrawWinner} /></details>}
              </div>
            </div>
          ))}
        </div>
      </div>)}
      {g.status === 'ARCHIVED' && <p className="small" style={{ margin: 0 }}>Ky giveaway është arkivuar.</p>}
    </div>

    {/* PJESËMARRËSIT */}
    <div className="sect" id="participants"><h2>Pjesëmarrësit</h2><span className="small">{counts.active.toLocaleString('en')} në short{counts.pending ? ` · ${counts.pending} pa konfirmuar email` : ''}{counts.dq ? ` · ${counts.dq} skualifikuar` : ''}</span></div>
    <div className="filters" style={{ alignItems: 'center' }}>
      {[['all', 'Të gjithë'], ['flagged', `⚠ Të dyshimtë${counts.flagged ? ` (${counts.flagged})` : ''}`], ['dq', 'Skualifikuar']].map(([k, l]) => <Link key={k} href={`/admin/giveaways/${id}?f=${k}${term ? `&q=${encodeURIComponent(term)}` : ''}#participants`} className={`chip${f === k ? ' on' : ''}`}>{l}</Link>)}
      <form method="get" action={`/admin/giveaways/${id}`} className="row gw-search" style={{ marginLeft: 'auto', flexWrap: 'nowrap' }}>
        <input type="hidden" name="f" value={f} /><input name="q" defaultValue={term} placeholder="Kërko emër, email, @telegram, #bileta" style={{ minWidth: 240 }} /><button className="btn btn-sm">Kërko</button>
      </form>
      <a className="btn btn-sm" href={`/admin/giveaways/${id}/export`}>⬇ CSV</a>
    </div>
    {entries.length ? (<div className="tblwrap"><table className="tbl gw-ptbl" style={{ minWidth: 640 }}>
      <thead><tr><th>Bileta</th><th>Emri</th><th>Telegram</th><th>Regjistruar</th><th></th></tr></thead>
      <tbody>{entries.map((e) => (<tr key={e.id} style={e.status === 'DISQUALIFIED' ? { opacity: 0.55 } : undefined}>
        <td className="mono" style={{ fontWeight: 700 }}>{ticketStr(e.ticket)}{e.won === 'WINNER' && ' 🏆'}</td>
        <td><div style={{ fontWeight: 600 }}>{e.full_name}{(e.risk_flags.length > 0 || e.same_net > 2) && e.status !== 'DISQUALIFIED' && <span title={[...e.risk_flags.map((x) => FLAG_UI[x] || x), e.same_net > 1 ? `${e.same_net} nga i njëjti rrjet` : ''].filter(Boolean).join(' · ')} style={{ marginLeft: 6, cursor: 'help' }}>⚠️</span>}</div>
          <div className="small mono">{e.email}</div>
          {e.status === 'PENDING_VERIFICATION' && <span className="b b-gold">pa konfirmuar email</span>}
          {e.status === 'DISQUALIFIED' && <div className="small" style={{ color: '#FF8A90' }}>Skualifikuar: {e.disqualify_reason}</div>}
          {(e.risk_flags.length > 0 || e.same_net > 2) && e.status !== 'DISQUALIFIED' && <div className="small">{[...e.risk_flags.map((x) => FLAG_UI[x] || x), e.same_net > 1 ? `${e.same_net} nga i njëjti rrjet` : ''].filter(Boolean).join(' · ')}</div>}</td>
        <td className="mono"><a href={`https://t.me/${e.telegram.replace(/^@/, '')}`} target="_blank" rel="noreferrer" style={{ display: 'inline-block', padding: '6px 0' }}>{e.telegram}</a></td>
        <td className="small">{dtDubai(e.created_at)}</td>
        <td style={{ textAlign: 'right' }}>{e.status === 'DISQUALIFIED'
          ? (!['COMPLETED', 'ARCHIVED'].includes(g.status) && <form action={reinstateEntry}>{H('giveaway_id', id)}{H('entry_id', e.id)}<SubmitOnce>Rikthe</SubmitOnce></form>)
          : e.won !== 'WINNER' && <details><summary className="btn btn-sm" style={{ listStyle: 'none' }}>Skualifiko</summary>
            <form action={disqualifyEntry} className="row" style={{ marginTop: 6, flexWrap: 'nowrap', justifyContent: 'flex-end' }}>{H('giveaway_id', id)}{H('entry_id', e.id)}<input name="reason" required minLength={5} maxLength={500} placeholder="Arsyeja" style={{ minHeight: 32, width: 170, fontSize: 13 }} /><SubmitOnce className="btn btn-sm btn-red">OK</SubmitOnce></form></details>}</td>
      </tr>))}</tbody>
    </table></div>) : <div className="card small" style={{ textAlign: 'center' }}>{term || f !== 'all' ? 'Asnjë rezultat.' : 'Ende pa pjesëmarrës. Ndaj linkun e giveaway-t.'}</div>}
    {filtered > per && <div className="row" style={{ marginTop: 10 }}>
      {page > 1 && <Link className="btn btn-sm" href={link({ p: page - 1 })}>← Para</Link>}
      <span className="small">Faqja {page} nga {Math.ceil(filtered / per)}</span>
      {page * per < filtered && <Link className="btn btn-sm" href={link({ p: page + 1 })}>Pas →</Link>}
    </div>}

    {/* TË TJERAT: të fshehura */}
    <details className="card" style={{ marginTop: 22 }} open={!!sp.err && !ERR[sp.err]}>
      <summary style={{ cursor: 'pointer', fontFamily: 'Sora', fontWeight: 700, padding: '6px 0' }}>✎ Ndrysho giveaway-n</summary>
      <div style={{ marginTop: 16 }}><GiveawayForm g={g} err={sp.err} prizes={prizes} locked={draws.length > 0} /></div>
    </details>
    <details className="card" style={{ marginTop: 12 }}>
      <summary style={{ cursor: 'pointer', fontFamily: 'Sora', fontWeight: 700, padding: '6px 0' }}>⋯ Më shumë: fshih, mbyll, arkivo, historia</summary>
      <div className="row" style={{ marginTop: 14 }}>
        {g.status !== 'DRAFT' && <form action={togglePublish}>{H('id', id)}<SubmitOnce>{g.published ? 'Fshihe nga faqja' : 'Shfaqe në faqe'}</SubmitOnce></form>}
        {['ACTIVE', 'PAUSED'].includes(g.status) && act('close', 'Mbyll regjistrimet pa short', 'btn btn-sm', 'Mbyll regjistrimet? Mund t’i rihapësh para shortit.')}
        {g.status === 'CLOSED' && !winner && act('reopen', 'Rihap regjistrimet')}
        {['DRAFT', 'CLOSED', 'COMPLETED'].includes(g.status) && act('archive', 'Arkivo')}
        {g.status === 'ARCHIVED' && act('unarchive', 'Nxirre nga arkivi')}
      </div>
      {draws.length > 0 && (<>
        <h3 style={{ fontSize: 15, margin: '20px 0 8px' }}>Historia e shortit</h3>
        <div className="tblwrap" data-history><table className="tbl" style={{ minWidth: 600 }}>
          <thead><tr><th>Raundi</th><th>Dhurata</th><th>Fituesi</th><th>Bileta</th><th>Koha</th><th>Statusi</th></tr></thead>
          <tbody>{draws.map((d) => <tr key={d.id}>
            <td className="mono">#{d.round}</td><td>{d.prize}</td><td>{d.full_name}</td><td className="mono">{ticketStr(d.ticket)}</td>
            <td className="small">{dtDubai(d.drawn_at, true)} · {d.eligible_count} pjesëmarrës</td>
            <td>{d.status === 'WINNER' ? <span className="b b-gold">Fitues</span> : <><span className="b b-red">Anuluar · {d.void_cause === 'UNCLAIMED' ? 'pa marrë' : 'skualifikuar'}</span><div className="small">{d.void_reason}</div></>}</td>
          </tr>)}</tbody>
        </table></div>
      </>)}
      <h3 style={{ fontSize: 15, margin: '20px 0 8px' }}>Regjistri i veprimeve</h3>
      {log.length ? <div className="tblwrap"><table className="tbl" style={{ minWidth: 560 }}>
        <tbody>{log.map((a, i) => <tr key={i}><td className="small">{dtDubai(a.created_at, true)}</td><td><b>{ACTION_UI[a.action] || a.action}</b>{a.ticket ? <span className="small mono"> {ticketStr(a.ticket)}</span> : null}</td><td className="small">{a.user_name || 'sistemi'}</td>
          <td className="small mono" style={{ wordBreak: 'break-word', maxWidth: 380 }}>{Object.entries(a.detail).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ')}</td></tr>)}</tbody>
      </table></div> : <p className="small">Ende pa veprime.</p>}
    </details>
  </>);
}
