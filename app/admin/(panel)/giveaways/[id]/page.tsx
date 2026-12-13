import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireOwner } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { dtDubai } from '@/lib/format';
import { bannerUrl, eligibleCount, G_COLS, money, phaseOf, ticketStr, type DrawRow, type Giveaway } from '@/lib/giveaways';
import { emailEnabled } from '@/lib/terms-notify';
import { CopyButton } from '@/components/aff/client';
import { disqualifyEntry, pickWinner, redrawWinner, reinstateEntry, setClaim, setGiveawayStatus, togglePublish } from '../actions';
import { DrawButton, RedrawForm, SubmitOnce } from '../client';
import { GiveawayForm, STATUS_UI } from '../form';

const SITE = 'https://www.oneggbot.com';
const OK: Record<string, string> = { created: 'Giveaway u krijua si draft. Shto foton, publikoje dhe aktivizoje.', saved: 'Ndryshimet u ruajtën.', status: 'Statusi u ndryshua.', published: 'Giveaway u publikua: shihet te /giveaways.', unpublished: 'Giveaway u fsheh nga faqja publike.', dq: 'Pjesëmarrësi u skualifikua.', reinstated: 'Pjesëmarrësi u rikthye.', claim: 'Statusi i çmimit u ruajt.' };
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
  const draws = await q<DrawRow & { full_name: string; email: string; telegram: string; reg_at: string; drawn_by_name: string | null; voided_by_name: string | null }>(
    `SELECT d.*, e.full_name, e.email, e.telegram, e.created_at AS reg_at, u.name AS drawn_by_name, v.name AS voided_by_name FROM giveaway_draws d JOIN giveaway_entries e ON e.id = d.entry_id
     LEFT JOIN users u ON u.id = d.drawn_by LEFT JOIN users v ON v.id = d.voided_by WHERE d.giveaway_id = $1 ORDER BY d.round DESC`, [id]);
  const winner = draws.find((d) => d.status === 'WINNER');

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
     FROM giveaway_entries e WHERE ${cond.join(' AND ')} ORDER BY e.ticket DESC LIMIT ${per} OFFSET ${(page - 1) * per}`, params);
  const log = await q<{ action: string; detail: Record<string, unknown>; created_at: string; user_name: string | null; ticket: number | null }>(
    `SELECT a.action, a.detail, a.created_at, u.name AS user_name, e.ticket FROM giveaway_audit a LEFT JOIN users u ON u.id = a.user_id LEFT JOIN giveaway_entries e ON e.id = a.entry_id
     WHERE a.giveaway_id = $1 AND a.action <> 'ENTRY_FLAGGED' ORDER BY a.created_at DESC LIMIT 60`, [id]);

  const [sl, sc] = STATUS_UI[g.status];
  const link = (o: Record<string, string | number>) => `/admin/giveaways/${id}?${new URLSearchParams({ f, ...(term ? { q: term } : {}), ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)])) })}#participants`;
  const act = (a: string, label: string, cls = 'btn btn-sm', confirmText?: string) => <form action={setGiveawayStatus}>{H('id', id)}{H('act', a)}<SubmitOnce className={cls} confirmText={confirmText}>{label}</SubmitOnce></form>;
  const claimDue = winner ? new Date(new Date(winner.drawn_at).getTime() + g.claim_days * 86400_000) : null;
  const tgUser = winner?.telegram.replace(/^@/, '');
  const winnerText = winner ? `Fituesi — ${g.title}\nEmri: ${winner.full_name}\nEmail: ${winner.email}\nTelegram: ${winner.telegram}\nBileta: ${ticketStr(winner.ticket)}\nRegjistruar: ${dtDubai(winner.reg_at)}\nShorti: ${dtDubai(winner.drawn_at)}\nPjesëmarrës të vlefshëm: ${winner.eligible_count}\nÇmimi: ${g.prize_name}` : '';

  return (<>
    <div className="top">
      <div><Link href="/admin/giveaways" className="small">← Giveaways</Link><h1>{g.title}</h1>
        <div className="row" style={{ marginTop: 8 }}><span className={`b ${sc}`}>{sl}</span><span className={`b ${g.published ? 'b-green' : 'b-gray'}`}>{g.published ? 'Publik' : 'I fshehur'}</span>
          {ph === 'UPCOMING' && <span className="b b-blue">Nis {dtDubai(g.starts_at)}</span>}{g.status !== 'CLOSED' && ph === 'CLOSED' && <span className="b b-blue">Afati mbaroi: regjistrimet mbyllur</span>}</div></div>
      <div className="row">
        <CopyButton text={url} label="Kopjo linkun" done="U kopjua" />
        {g.published && g.status !== 'DRAFT' && <a className="btn btn-sm" href={`/giveaways/${g.slug}`} target="_blank" rel="noreferrer">Faqja publike ↗</a>}
        <a className="btn btn-sm" href={`/admin/giveaways/${id}/live`}>⛶ Ekrani live</a>
      </div>
    </div>
    {sp.ok && OK[sp.ok] && <div className="ok">{OK[sp.ok]}</div>}
    {sp.err && ERR[sp.err] && <div className="alert">{ERR[sp.err]}</div>}
    {sp.msg && <div className="alert">{sp.msg}</div>}
    {g.require_email_verification && !emailEnabled() && <div className="alert">Konfirmimi i email-it është aktiv, por dërgimi i email-it nuk është konfiguruar. Pjesëmarrësit do të pranohen pa konfirmim.</div>}

    <div className="grid two">
      <div className="card" id="winner" style={winner ? undefined : { display: 'grid', gap: 14, alignContent: 'start' }}>
        {winner ? (<div className="gw-win-card" style={{ margin: -20, padding: 22, borderRadius: 20 }}>
          <div className="sect" style={{ marginTop: 0 }}><h2>🏆 Fituesi{draws.length > 1 ? ` · raundi ${winner.round}` : ''}</h2><span className={`b ${winner.claim_status === 'DELIVERED' ? 'b-green' : winner.claim_status === 'CLAIMED' ? 'b-blue' : 'b-gold'}`}>{winner.claim_status === 'DELIVERED' ? 'Çmimi u dorëzua' : winner.claim_status === 'CLAIMED' ? 'Çmimi u mor' : 'Pa marrë ende'}</span></div>
          <dl className="kv" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 16px', margin: 0 }}>
            <dt className="small">Emri</dt><dd style={{ margin: 0, fontWeight: 700, fontSize: 18 }}>{winner.full_name}</dd>
            <dt className="small">Email</dt><dd style={{ margin: 0 }} className="mono">{winner.email}</dd>
            <dt className="small">Telegram</dt><dd style={{ margin: 0 }} className="mono">{winner.telegram}</dd>
            <dt className="small">Bileta</dt><dd style={{ margin: 0, color: 'var(--gold)', fontWeight: 700 }} className="mono">{ticketStr(winner.ticket)}</dd>
            <dt className="small">Regjistruar</dt><dd style={{ margin: 0 }}>{dtDubai(winner.reg_at, true)}</dd>
            <dt className="small">Shorti</dt><dd style={{ margin: 0 }}>{dtDubai(winner.drawn_at, true)}{winner.drawn_by_name ? ` · ${winner.drawn_by_name}` : ''}</dd>
            <dt className="small">Pjesëmarrës</dt><dd style={{ margin: 0 }}>{winner.eligible_count.toLocaleString('en')} të vlefshëm (indeksi i rastësishëm {winner.random_index})</dd>
            <dt className="small">Afati i marrjes</dt><dd style={{ margin: 0 }}>{dtDubai(claimDue)} ({g.claim_days} ditë)</dd>
          </dl>
          <div className="row" style={{ marginTop: 16 }}>
            <CopyButton text={winnerText} label="Kopjo të dhënat" done="U kopjuan" />
            <a className="btn btn-sm" href={`https://t.me/${tgUser}`} target="_blank" rel="noreferrer">Kontakto në Telegram ↗</a>
            {winner.claim_status === 'UNCLAIMED' && <form action={setClaim}>{H('id', id)}{H('to', 'CLAIMED')}<SubmitOnce>✓ Shëno: çmimi u mor</SubmitOnce></form>}
            {winner.claim_status !== 'DELIVERED' && <form action={setClaim}>{H('id', id)}{H('to', 'DELIVERED')}<SubmitOnce className="btn btn-sm btn-red">✓ Shëno: çmimi u dorëzua</SubmitOnce></form>}
          </div>
          <a className="btn" href={`/admin/giveaways/${id}/live`} style={{ marginTop: 14, width: '100%', minHeight: 48 }}>▶ Hap shortin live (përsërit animacionin)</a>
          {winner.claim_status !== 'DELIVERED' && (
            <details style={{ marginTop: 14 }}>
              <summary className="small" style={{ cursor: 'pointer' }}>Short i ri (vetëm nëse fituesi skualifikohet ose nuk e merr çmimin në afat)</summary>
              <RedrawForm id={id} claimDays={g.claim_days} eligible={eligible} action={redrawWinner} />
            </details>
          )}
        </div>) : (<>
          <div className="sect" style={{ marginTop: 0 }}><h2>Shorti</h2><span className="small">{eligible.toLocaleString('en')} pjesëmarrës të vlefshëm</span></div>
          {g.status === 'DRAFT' ? <p className="small" style={{ margin: 0 }}>Aktivizoje giveaway-n që të pranojë pjesëmarrës. Pastaj bëj shortin kur të duash.</p> : <DrawButton id={id} eligible={eligible} action={pickWinner} />}
          <p className="small" style={{ margin: 0 }}>Shorti mund të bëhet në çdo kohë, edhe pa datë mbarimi. Fituesi zgjidhet në server me gjenerator kriptografik (çdo biletë ka të njëjtin shans), ruhet menjëherë dhe nuk ndryshon. Pastaj hapet ekrani i plotë për transmetim live.</p>
          {eligible === 0 && g.status !== 'DRAFT' && <p className="small" style={{ margin: 0, color: '#F2C766' }}>Ende pa pjesëmarrës të vlefshëm.</p>}
        </>)}
      </div>

      <div className="card" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
        <div className="sect" style={{ marginTop: 0 }}><h2>Statusi dhe dukshmëria</h2></div>
        <div className="row">
          <form action={togglePublish}>{H('id', id)}<SubmitOnce className={`btn btn-sm${g.published ? '' : ' btn-red'}`}>{g.published ? 'Fshihe nga faqja' : 'Publikoje'}</SubmitOnce></form>
          {g.status === 'DRAFT' && act('activate', '▶ Aktivizo regjistrimet', 'btn btn-sm btn-red')}
          {g.status === 'ACTIVE' && act('pause', '⏸ Pauzo regjistrimet')}
          {g.status === 'PAUSED' && act('resume', '▶ Rifillo regjistrimet', 'btn btn-sm btn-red')}
          {['ACTIVE', 'PAUSED'].includes(g.status) && act('close', '■ Mbyll regjistrimet', 'btn btn-sm', 'Mbyll regjistrimet? Askush tjetër nuk mund të regjistrohet. Mund t’i rihapësh para shortit.')}
          {g.status === 'CLOSED' && !winner && act('reopen', 'Rihap regjistrimet')}
          {['DRAFT', 'CLOSED', 'COMPLETED'].includes(g.status) && act('archive', 'Arkivo')}
          {g.status === 'ARCHIVED' && act('unarchive', 'Nxirre nga arkivi')}
        </div>
        <div className="small">
          {g.status === 'DRAFT' && 'Draft: nuk shihet publikisht dhe nuk pranon pjesëmarrës.'}
          {g.status === 'ACTIVE' && (ph === 'OPEN' ? 'Regjistrimet janë të hapura.' : ph === 'UPCOMING' ? `Regjistrimet hapen ${dtDubai(g.starts_at)}.` : 'Afati mbaroi: regjistrimet janë mbyllur automatikisht. Mund të bësh shortin.')}
          {g.status === 'PAUSED' && 'Regjistrimet janë në pauzë.'}
          {g.status === 'CLOSED' && 'Regjistrimet janë mbyllur. Gati për short.'}
          {g.status === 'COMPLETED' && 'Shorti u krye. Giveaway shfaqet te “Previous Giveaways”.'}
          {g.status === 'ARCHIVED' && 'I arkivuar.'}
          {!g.published && g.status !== 'DRAFT' && ' Nuk shihet publikisht derisa ta publikosh.'}
        </div>
        <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 14px', margin: '6px 0 0' }} className="small">
          <dt>Linku</dt><dd style={{ margin: 0 }} className="mono">{url}</dd>
          <dt>Çmimi</dt><dd style={{ margin: 0 }}>{g.prize_name} · {money(g.prize_value_cents, g.currency)}</dd>
          <dt>Fillon</dt><dd style={{ margin: 0 }}>{g.starts_at ? dtDubai(g.starts_at) : 'menjëherë pas aktivizimit'}</dd>
          <dt>Mbaron</dt><dd style={{ margin: 0 }}>{g.ends_at ? dtDubai(g.ends_at) : 'pa datë: e mbyll ti / me short'}</dd>
          <dt>Email</dt><dd style={{ margin: 0 }}>{g.require_email_verification ? 'kërkohet konfirmimi' : 'pa konfirmim'}</dd>
        </dl>
        {bannerUrl(g) && <img src={bannerUrl(g)!} alt="" style={{ width: '100%', borderRadius: 14, border: '1px solid var(--line2)', marginTop: 6 }} />}
      </div>
    </div>

    <div className="sect" id="participants"><h2>Pjesëmarrësit · {counts.total.toLocaleString('en')}</h2><a className="btn btn-sm" href={`/admin/giveaways/${id}/export`}>⬇ Eksporto CSV</a></div>
    <div className="grid kpis" style={{ marginBottom: 14 }}>
      {[['Gjithsej', counts.total], ['Aktivë (në short)', counts.active], ['Pa konfirmuar', counts.pending], ['Skualifikuar', counts.dq], ['Me sinjale dyshimi', counts.flagged]].map(([k, v]) =>
        <div key={k as string} className="card kpi" style={{ padding: 14 }}><div className="k">{k}</div><div className="v" style={{ fontSize: 24 }}>{(v as number).toLocaleString('en')}</div></div>)}
    </div>
    <div className="filters" style={{ alignItems: 'center' }}>
      {[['all', 'Të gjithë'], ['active', 'Aktivë'], ['pending', 'Pa konfirmuar'], ['flagged', 'Të dyshimtë'], ['dq', 'Skualifikuar']].map(([k, l]) => <Link key={k} href={`/admin/giveaways/${id}?f=${k}${term ? `&q=${encodeURIComponent(term)}` : ''}#participants`} className={`chip${f === k ? ' on' : ''}`}>{l}</Link>)}
      <form method="get" action={`/admin/giveaways/${id}`} className="row" style={{ marginLeft: 'auto' }}>
        <input type="hidden" name="f" value={f} /><input name="q" defaultValue={term} placeholder="Emri, email, @telegram ose #bileta" style={{ minWidth: 260 }} /><button className="btn btn-sm">Kërko</button>
      </form>
    </div>
    {entries.length ? (<div className="tblwrap"><table className="tbl">
      <thead><tr><th>Bileta</th><th>Pjesëmarrësi</th><th>Telegram</th><th>Statusi</th><th>Sinjale</th><th>Regjistruar</th><th></th></tr></thead>
      <tbody>{entries.map((e) => {
        const [el, ec] = ENTRY_UI[e.status];
        return (<tr key={e.id}>
          <td className="mono" style={{ fontWeight: 700 }}>{ticketStr(e.ticket)}{e.won && <div><span className={`b ${e.won === 'WINNER' ? 'b-gold' : 'b-gray'}`}>{e.won === 'WINNER' ? '🏆 fitues' : 'fitues i anuluar'}</span></div>}</td>
          <td><div style={{ fontWeight: 600 }}>{e.full_name}</div><div className="small mono">{e.email}</div></td>
          <td className="mono"><a href={`https://t.me/${e.telegram.replace(/^@/, '')}`} target="_blank" rel="noreferrer">{e.telegram}</a></td>
          <td><span className={`b ${ec}`}>{el}</span>{e.disqualify_reason && <div className="small" style={{ maxWidth: 220 }}>{e.disqualify_reason}</div>}</td>
          <td style={{ maxWidth: 220 }}>{e.risk_flags.map((x) => <span key={x} className="b b-gold" style={{ margin: '0 4px 4px 0' }}>{FLAG_UI[x] || x}</span>)}{e.same_net > 1 && <div className="small">{e.same_net} regjistrime nga i njëjti rrjet</div>}{!e.risk_flags.length && e.same_net <= 1 && <span className="small">—</span>}</td>
          <td className="small">{dtDubai(e.created_at)}</td>
          <td>{e.status === 'DISQUALIFIED'
            ? (!['COMPLETED', 'ARCHIVED'].includes(g.status) && <form action={reinstateEntry}>{H('giveaway_id', id)}{H('entry_id', e.id)}<SubmitOnce>Rikthe</SubmitOnce></form>)
            : e.won !== 'WINNER' && <form action={disqualifyEntry} className="row" style={{ flexWrap: 'nowrap' }}>{H('giveaway_id', id)}{H('entry_id', e.id)}<input name="reason" required minLength={5} maxLength={500} placeholder="Arsyeja" style={{ minHeight: 32, width: 150, fontSize: 13 }} /><SubmitOnce>Skualifiko</SubmitOnce></form>}</td>
        </tr>);
      })}</tbody>
    </table></div>) : <div className="card small" style={{ textAlign: 'center' }}>{term || f !== 'all' ? 'Asnjë pjesëmarrës me këtë kërkim/filtër.' : 'Ende pa pjesëmarrës.'}</div>}
    {filtered > per && <div className="row" style={{ marginTop: 10 }}>
      {page > 1 && <Link className="btn btn-sm" href={link({ p: page - 1 })}>← Para</Link>}
      <span className="small">Faqja {page} nga {Math.ceil(filtered / per)} · {filtered.toLocaleString('en')} rezultate</span>
      {page * per < filtered && <Link className="btn btn-sm" href={link({ p: page + 1 })}>Pas →</Link>}
    </div>}

    {draws.length > 0 && (<>
      <div className="sect"><h2>Historia e shortit</h2><span className="small">e plotë, e pandryshueshme</span></div>
      <div className="tblwrap"><table className="tbl">
        <thead><tr><th>Raundi</th><th>Fituesi</th><th>Bileta</th><th>Pjesëmarrës</th><th>Koha</th><th>Statusi</th><th>Gjurma e listës (SHA-256)</th></tr></thead>
        <tbody>{draws.map((d) => <tr key={d.id}>
          <td className="mono">#{d.round}</td><td>{d.full_name}<div className="small">{d.telegram}</div></td><td className="mono">{ticketStr(d.ticket)}</td><td className="mono">{d.eligible_count} · idx {d.random_index}</td>
          <td className="small">{dtDubai(d.drawn_at, true)}{d.drawn_by_name ? <div>{d.drawn_by_name}</div> : null}</td>
          <td>{d.status === 'WINNER' ? <span className="b b-gold">Fitues</span> : <><span className="b b-red">Anuluar · {d.void_cause === 'UNCLAIMED' ? 'pa marrë' : 'skualifikuar'}</span><div className="small" style={{ maxWidth: 240 }}>{d.void_reason} · {dtDubai(d.voided_at)}{d.voided_by_name ? ` · ${d.voided_by_name}` : ''}</div></>}</td>
          <td className="mono small" style={{ wordBreak: 'break-all', maxWidth: 200 }}>{d.eligible_sha256.slice(0, 24)}…</td>
        </tr>)}</tbody>
      </table></div>
    </>)}

    <details className="card" style={{ marginTop: 22 }} open={!!sp.err && !ERR[sp.err]}>
      <summary style={{ cursor: 'pointer', fontFamily: 'Sora', fontWeight: 700 }}>Ndrysho detajet e giveaway</summary>
      <div style={{ marginTop: 16 }}><GiveawayForm g={g} err={sp.err} /></div>
    </details>

    <div className="sect"><h2>Regjistri i veprimeve</h2><span className="small">shortet, skualifikimet dhe ndryshimet</span></div>
    {log.length ? <div className="tblwrap"><table className="tbl" style={{ minWidth: 600 }}>
      <thead><tr><th>Koha</th><th>Veprimi</th><th>Nga</th><th>Detaje</th></tr></thead>
      <tbody>{log.map((a, i) => <tr key={i}><td className="small">{dtDubai(a.created_at, true)}</td><td><b>{ACTION_UI[a.action] || a.action}</b>{a.ticket ? <span className="small mono"> {ticketStr(a.ticket)}</span> : null}</td><td className="small">{a.user_name || 'sistemi'}</td>
        <td className="small mono" style={{ wordBreak: 'break-word', maxWidth: 420 }}>{Object.entries(a.detail).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ')}</td></tr>)}</tbody>
    </table></div> : <p className="small">Ende pa veprime.</p>}
  </>);
}
