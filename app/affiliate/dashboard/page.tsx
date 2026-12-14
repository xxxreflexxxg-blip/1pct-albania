import { redirect } from 'next/navigation';
import { getCustomer } from '@/lib/customer-session';
import { open } from '@/lib/crypto-box';
import { one } from '@/lib/db';
import { otpauthUrl } from '@/lib/totp';
import { getSettings } from '@/lib/settings';
import { siteUrl } from '@/lib/accounts';
import { T, type TDict } from '@/lib/aff/i18n';
import { RANKS } from '@/lib/aff/config';
import * as Q from '@/lib/aff/queries';
import { withdrawEligibility } from '@/lib/aff/wallet';
import { releaseDue } from '@/lib/aff/engine';
import { DEFAULT_MATERIALS } from '@/lib/aff/materials';
import { BarChart } from '@/components/aff/charts';
import { RankBadge } from '@/components/aff/rank';
import { CopyButton, FileField, NetworkTree, QrCode, ShareButton } from '@/components/aff/client';
import { appeal, cancelWithdrawal, confirm2fa, disable2fa, saveCode, savePayout, saveProfile, start2fa, uploadKyc, withdraw } from '../actions';

export const dynamic = 'force-dynamic';
type SP = Record<string, string | undefined>;
const TABS = ['overview', 'links', 'team', 'tree', 'commissions', 'ranks', 'analytics', 'wallet', 'withdrawals', 'marketing', 'support', 'settings'] as const;
const NAV_KEY: Record<string, keyof TDict> = { overview: 'nav_overview', links: 'nav_links', team: 'nav_team', tree: 'nav_tree', commissions: 'nav_commissions', ranks: 'nav_ranks', analytics: 'nav_analytics', wallet: 'nav_wallet', withdrawals: 'nav_withdrawals', marketing: 'nav_marketing', support: 'nav_support', settings: 'nav_settings' };
const STATUS_CLS: Record<string, string> = { PENDING: 'b-blue', UNDER_REVIEW: 'b-gold', AVAILABLE: 'b-green', RESERVED: 'b-gold', FROZEN: 'b-red', PROCESSING: 'b-blue', PAID: 'b-green', REVERSED: 'b-red', CANCELLED: 'b-gray',
  REQUESTED: 'b-blue', APPROVED: 'b-blue', COMPLETED: 'b-green', REJECTED: 'b-red', FAILED: 'b-red' };
const eur = (c: number) => (c < 0 ? '−' : '') + '€' + (Math.abs(c) / 100).toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (b: number) => (b / 100).toLocaleString('en-IE', { maximumFractionDigits: 2 }) + '%';
const d = (v: string | null) => (v ? new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Dubai' }) : '—');
const qs = (o: SP) => Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join('&');


export default async function Dashboard(props: { searchParams: Promise<SP> }) {
  const sp = await props.searchParams;
  const c = await getCustomer();
  if (!c) redirect('/account/login?next=/affiliate/dashboard');
  const a = await Q.myAffiliate(c.id);
  if (!a) redirect('/affiliate/join');
  await releaseDue({ affiliateId: a.id }).catch(() => {});
  const { t, lang } = await T();
  const tab = (TABS as readonly string[]).includes(sp.tab || '') ? sp.tab! : 'overview';
  const site = await siteUrl();
  const link = `${site}/?ref=${a.code}`;
  const nav = TABS.map((k) => ({ k, label: t[NAV_KEY[k]] }));
  const msg = sp.ok ? <div className="ok">{okText(sp.ok)}</div> : sp.err ? <div className="alert" role="alert">{errText(sp.err, t)}</div> : null;
  return (
    <div className="aff-shell">
      <aside className="aff-side" aria-label={t.partner_dashboard}>
        <div className="rk"><div className="small mono">{a.public_name}</div><RankBadge rank={a.rank} /><div className="small" style={{ marginTop: 6 }}>{t.direct_rate}: <b className="mono" style={{ color: 'var(--gold)' }}>{pct(a.rank_rate_bps)}</b></div></div>
        {nav.map((n) => <a key={n.k} href={`?tab=${n.k}`} className={n.k === tab ? 'on' : ''} aria-current={n.k === tab ? 'page' : undefined}>{n.label}</a>)}
      </aside>
      <main>
        <nav className="aff-mobnav" aria-label={t.partner_dashboard}>{nav.map((n) => <a key={n.k} href={`?tab=${n.k}`} className={n.k === tab ? 'on' : ''}>{n.label}</a>)}</nav>
        <div className="aff-h"><div><div className="small mono">THE 1% PARTNERS · {a.code}</div><h1>{t[NAV_KEY[tab]]}</h1></div></div>
        {sp.welcome && <div className="ok">Welcome to The 1% Partners. Your link is ready below.</div>}
        {a.status === 'UNDER_REVIEW' && <div className="alert">{t.under_review_banner}</div>}
        {a.status === 'SUSPENDED' && <div className="alert">{t.suspended_banner}</div>}
        {msg}
        {tab === 'overview' && <Overview affId={a.id} sp={sp} t={t} link={link} />}
        {tab === 'links' && <Links code={a.code} site={site} sp={sp} t={t} codeChanged={a.code_changed_at} />}
        {tab === 'team' && <Team affId={a.id} sp={sp} t={t} />}
        {tab === 'tree' && <section className="card"><NetworkTree rootName={`${a.public_name} (you)`} labels={{ none: t.none, more: t.next, expand: t.expand, qualified: t.qualified, active: 'ACTIVE', inactive: 'INACTIVE', sales: t.sales.toLowerCase() }} /></section>}
        {tab === 'commissions' && <Commissions affId={a.id} sp={sp} t={t} />}
        {tab === 'ranks' && <Ranks affId={a.id} t={t} />}
        {tab === 'analytics' && <Analytics affId={a.id} sp={sp} t={t} />}
        {tab === 'wallet' && <Wallet affId={a.id} sp={sp} t={t} />}
        {tab === 'withdrawals' && <Withdrawals affId={a.id} t={t} sp={sp} />}
        {tab === 'marketing' && <Marketing lang={lang} t={t} link={link} />}
        {tab === 'support' && <Support affId={a.id} t={t} status={a.status} />}
        {tab === 'settings' && <Settings a={a} t={t} sp={sp} email={c.email} />}
      </main>
    </div>
  );
}

function okText(k: string) {
  return ({ code: 'Your referral code was updated. Old links keep working.', profile: 'Profile saved.', '2fa': 'Two-factor authentication is enabled.', '2fa_off': 'Two-factor authentication was disabled.',
    kyc: 'Document received. We will review it shortly.', payout: 'Payout destination saved. Withdrawals are paused for 72 hours for your security.', cancelled: 'Withdrawal cancelled. The amount is back in your available balance.',
    appeal: 'Your appeal was submitted. We will reply here.' } as Record<string, string>)[k] || (k.startsWith('W-') ? `Withdrawal ${k} requested. It will be reviewed before the next payout day.` : 'Done.');
}
function errText(k: string, t: TDict) {
  const m: Record<string, string> = { code: 'The 2FA code is incorrect.', wait: 'Too many attempts. Try again in 15 minutes.', name: 'Choose a public name of 2–30 characters (no emails or links).',
    doc: 'Upload a JPG, PNG or PDF up to 5 MB.', kyc_done: 'Your identity is already verified.', payout: 'Enter a valid USDT TRC20 address or IBAN.', short: 'Please write at least 10 characters.', open: 'You already have an open appeal.',
    BALANCE: 'Insufficient available balance.', MIN: `${t.req_MIN}.`, STATE: 'This action is no longer possible.', '2fa_on': 'Two-factor authentication is already on.' };
  const req = (t as Record<string, string>)['req_' + k];
  return m[k] || req || decodeURIComponent(k);
}

function DateRange({ sp, t, tab, extra }: { sp: SP; t: TDict; tab: string; extra?: React.ReactNode }) {
  const r = Q.parseRange(sp);
  return (<form className="aff-row" style={{ marginBottom: 14 }}><input type="hidden" name="tab" value={tab} />
    <div><label>{t.from}</label><input type="date" name="from" defaultValue={r.from} /></div><div><label>{t.to}</label><input type="date" name="to" defaultValue={r.to} /></div>
    {extra}<button className="btn">{t.apply}</button></form>);
}

async function Overview({ affId, sp, t, link }: { affId: number; sp: SP; t: TDict; link: string }) {
  const o = await Q.overview(affId);
  const unit = (['day', 'week', 'month'] as const).find((u) => u === sp.unit) || 'day';
  const r = Q.parseRange(sp, unit === 'month' ? 365 : unit === 'week' ? 120 : 30);
  const series = await Q.earningsSeries(affId, r, unit);
  const b = o.balances;
  const k = (label: string, v: string, sub?: string, gold = false) => <div className="aff-kpi"><div className="k">{label}</div><div className={`v ${gold ? 'g' : ''}`}>{v}</div>{sub && <div className="s">{sub}</div>}</div>;
  return (<>
    <div className="aff-link" style={{ marginBottom: 16 }}><span style={{ flex: 1 }}>{link}</span><CopyButton text={link} label={t.copy} done={t.copied} /><ShareButton url={link} label={t.share} title="GG BOT — 1% Albania" /></div>
    <div className="aff-kpis">
      {k(t.total_earnings, eur(o.stats.total), undefined, true)}{k(t.available, eur(b.available), b.available < 0 ? 'Recoverable from future earnings' : undefined, true)}{k(t.pending, eur(b.pending))}
      {k(t.reserved, eur(b.reserved))}{k(t.frozen, eur(b.frozen))}{k(t.withdrawn, eur(b.withdrawn), b.processing ? `${t.processing}: ${eur(b.processing)}` : undefined)}
      {k(t.personal_sales, String(o.stats.personal_sales), eur(o.stats.personal_rev))}{k(t.team_sales, String(o.stats.team_sales), eur(o.stats.team_rev))}{k(t.invited, String(o.qual.invited))}
      {k(t.qualified, String(o.qual.qualified))}{k(t.next_payout, d(o.nextPayout))}
    </div>
    <Locked affId={affId} t={t} />
    <section className="aff-sec card">
      <div className="aff-h" style={{ marginBottom: 6 }}><h2 style={{ fontSize: 17 }}>{t.earnings}</h2>
        <div className="row" style={{ gap: 6 }}>{(['day', 'week', 'month'] as const).map((u) => <a key={u} className={`btn btn-sm ${u === unit ? 'btn-red' : ''}`} href={`?${qs({ tab: 'overview', unit: u })}`}>{u === 'day' ? t.daily : u === 'week' ? t.weekly : t.monthly}</a>)}</div></div>
      <BarChart data={series.map((s) => ({ label: s.bucket, value: s.cents }))} fmt={eur} empty={t.empty_comm} />
    </section>
  </>);
}

async function Links({ code, site, sp, t, codeChanged }: { code: string; site: string; sp: SP; t: TDict; codeChanged: string | null }) {
  const robots = await Q.robotsList();
  const link = `${site}/?ref=${code}`;
  const camp = (sp.c || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30);
  const prod = robots.find((r) => r.slug === sp.p)?.slug;
  const built = camp || prod ? `${site}/${prod ? 'robot' : ''}?ref=${code}${prod ? `&p=${prod}` : ''}${camp ? `&c=${camp}` : ''}` : null;
  return (<>
    <section className="card" style={{ display: 'grid', gap: 18, gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))' }}>
      <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}><h2 style={{ fontSize: 17 }}>{t.your_link}</h2>
        <div className="aff-link"><span style={{ flex: 1 }}>{link}</span><CopyButton text={link} label={t.copy} done={t.copied} /><ShareButton url={link} label={t.share} title="GG BOT — 1% Albania" /></div>
        <p className="small">Attribution: first valid click wins for 30 days. Links opened inside hidden frames or by automated traffic are not counted.</p></div>
      <div><h2 style={{ fontSize: 17, marginBottom: 10 }}>{t.qr}</h2><QrCode text={link} /></div>
    </section>
    <section className="aff-sec card"><h2 style={{ fontSize: 17, marginBottom: 10 }}>{t.product_links}</h2>
      <div style={{ display: 'grid', gap: 8 }}>{robots.filter((r) => r.price_cents > 0).map((r) => { const u = `${site}/robot?ref=${code}&p=${r.slug}`; return <div key={r.slug} className="aff-link"><b style={{ minWidth: 130 }}>{r.name}</b><span style={{ flex: 1 }}>{u}</span><CopyButton text={u} label={t.copy} done={t.copied} /></div>; })}</div>
    </section>
    <section className="aff-sec card"><h2 style={{ fontSize: 17, marginBottom: 10 }}>{t.campaign_links}</h2>
      <form className="aff-row"><input type="hidden" name="tab" value="links" /><div><label>{t.campaign_name}</label><input name="c" defaultValue={camp} maxLength={30} pattern="[A-Za-z0-9_-]*" /></div>
        <div><label>{t.product}</label><select name="p" defaultValue={prod || ''}><option value="">—</option>{robots.filter((r) => r.price_cents > 0).map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}</select></div><button className="btn">{t.build}</button></form>
      {built && <div className="aff-link" style={{ marginTop: 12 }}><span style={{ flex: 1 }}>{built}</span><CopyButton text={built} label={t.copy} done={t.copied} /></div>}
    </section>
    <section className="aff-sec card"><h2 style={{ fontSize: 17, marginBottom: 6 }}>{t.custom_code}</h2>
      <p className="small" style={{ marginTop: 0 }}>4–16 letters or digits. Brand names, staff terms and existing codes are not allowed. You can change it once every 30 days; previous links keep working.{codeChanged ? ` Last change: ${d(codeChanged)}.` : ''}</p>
      <form action={saveCode} className="aff-row"><div><input name="code" defaultValue={code} maxLength={16} pattern="[A-Za-z0-9]{4,16}" required /></div><button className="btn">{t.save}</button></form>
    </section>
  </>);
}

async function Team({ affId, sp, t }: { affId: number; sp: SP; t: TDict }) {
  const tot = await Q.teamTotals(affId);
  const qual = await (await import('@/lib/aff/engine')).qualification(affId);
  const page = Number(sp.page) || 1;
  const m = await Q.teamMembers(affId, { level: Number(sp.level) || undefined, q: sp.q, filter: sp.f, page });
  const k = (label: string, v: string) => <div className="aff-kpi"><div className="k">{label}</div><div className="v">{v}</div></div>;
  return (<>
    <div className="aff-kpis">{k(t.team_l1, String(tot?.l1 ?? 0))}{k(t.team_l2, String(tot?.l2 ?? 0))}{k(t.team_l3, String(tot?.l3 ?? 0))}{k(t.active_members, String(tot?.active ?? 0))}
      {k(t.qualified, String(qual.qualified))}{k(t.team_sales, String(tot?.team_sales ?? 0))}{k(t.team_commissions, eur(tot?.team_earned ?? 0))}</div>
    <section className="aff-sec">
      <form className="aff-row" style={{ marginBottom: 12 }}><input type="hidden" name="tab" value="team" />
        <div><label>{t.search}</label><input name="q" defaultValue={sp.q || ''} maxLength={40} /></div>
        <div><label>{t.level}</label><select name="level" defaultValue={sp.level || ''}><option value="">{t.all}</option><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></div>
        <div><label>{t.status}</label><select name="f" defaultValue={sp.f || ''}><option value="">{t.all}</option><option value="active">Active</option><option value="qualified">{t.qualified}</option></select></div>
        <button className="btn">{t.filter}</button></form>
      {m.rows.length === 0 ? <div className="aff-empty">{t.none}</div> : (
        <div className="tblwrap"><table className="tbl"><thead><tr><th>Partner</th><th>{t.level}</th><th>{t.joined}</th><th>{t.status}</th><th>{t.sales}</th><th>{t.your_earnings_from}</th></tr></thead>
          <tbody>{m.rows.map((r) => <tr key={r.id}><td><b>{r.public_name}</b></td><td>L{r.level}</td><td className="mono">{r.joined}</td>
            <td><span className={`b ${r.qualified ? 'b-green' : r.status === 'ACTIVE' ? 'b-blue' : 'b-gray'}`}>{r.qualified ? t.qualified : r.status}</span></td><td>{r.sales}</td><td className="mono">{eur(r.my_earned)}</td></tr>)}</tbody></table></div>)}
      <Pager sp={sp} tab="team" page={m.page} more={m.more} t={t} />
      <p className="small">Only public partner names are shown. Customer and partner contact, payment and trading details are never visible.</p>
    </section>
  </>);
}
function Pager({ sp, tab, page, more, t }: { sp: SP; tab: string; page: number; more: boolean; t: TDict }) {
  if (page <= 1 && !more) return null;
  return <div className="row" style={{ gap: 8, marginTop: 10 }}>{page > 1 && <a className="btn btn-sm" href={`?${qs({ ...sp, tab, page: String(page - 1) })}`}>← {t.prev}</a>}{more && <a className="btn btn-sm" href={`?${qs({ ...sp, tab, page: String(page + 1) })}`}>{t.next} →</a>}</div>;
}

async function Commissions({ affId, sp, t }: { affId: number; sp: SP; t: TDict }) {
  const r = await Q.commissions(affId, sp);
  const ev = await Q.commissionEvents(affId, r.rows.map((x) => x.id));
  const robots = await Q.robotsList();
  return (<>
    <form className="aff-row" style={{ marginBottom: 12 }}><input type="hidden" name="tab" value="commissions" />
      <div><label>{t.from}</label><input type="date" name="from" defaultValue={sp.from || ''} /></div><div><label>{t.to}</label><input type="date" name="to" defaultValue={sp.to || ''} /></div>
      <div><label>{t.status}</label><select name="status" defaultValue={sp.status || ''}><option value="">{t.all}</option>{['PENDING', 'UNDER_REVIEW', 'AVAILABLE', 'FROZEN', 'PROCESSING', 'PAID', 'REVERSED', 'CANCELLED'].map((s) => <option key={s}>{s}</option>)}</select></div>
      <div><label>{t.level}</label><select name="level" defaultValue={sp.level || ''}><option value="">{t.all}</option><option>1</option><option>2</option><option>3</option></select></div>
      <div><label>{t.product}</label><select name="product" defaultValue={sp.product || ''}><option value="">{t.all}</option>{robots.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</select></div>
      <div><label>{t.min}</label><input name="min" inputMode="decimal" defaultValue={sp.min || ''} /></div><div><label>{t.max}</label><input name="max" inputMode="decimal" defaultValue={sp.max || ''} /></div>
      <button className="btn">{t.filter}</button><a className="btn" href={`/affiliate/export?type=commissions&${qs({ from: sp.from, to: sp.to, status: sp.status, level: sp.level, product: sp.product })}`}>{t.download_csv}</a></form>
    {r.rows.length === 0 ? <div className="aff-empty">{t.empty_comm}</div> : (
      <div className="tblwrap"><table className="tbl"><thead><tr><th>{t.id}</th><th>{t.order}</th><th>{t.product}</th><th>{t.sale_date}</th><th>{t.level}</th><th>{t.rate}</th><th>{t.base}</th><th>{t.amount}</th><th>{t.status}</th><th>{t.withdrawable_from}</th><th>{t.reserve}</th></tr></thead>
        <tbody>{r.rows.map((x) => (<tr key={x.id}>
          <td className="mono" style={{ fontSize: 12 }}>{x.public_id}<details><summary className="small">{t.history}</summary>
            <ul className="small" style={{ margin: '6px 0 0', paddingLeft: 16 }}>{ev.filter((e) => e.commission_id === x.id).map((e, i) => <li key={i}>{d(e.created_at)} · {e.to_status}{e.amount_cents != null ? ` (${eur(e.amount_cents)})` : ''} — {e.reason}</li>)}</ul></details></td>
          <td className="mono">#GG-{x.number}</td><td>{x.product}</td><td>{d(x.sale_at)}</td><td>L{x.level}</td><td className="mono">{pct(x.rate_bps)}</td><td className="mono">{eur(x.base_cents)}</td>
          <td className="mono"><b>{eur(x.amount_cents)}</b> {x.currency}{x.note && <div className="small">{x.note}</div>}</td><td><span className={`b ${STATUS_CLS[x.status] || 'b-gray'}`}>{x.status.replace('_', ' ')}</span></td>
          <td><LockCell c={x} t={t} /></td><td className="mono">{eur(x.reserve_cents)}<div className="small">{x.reserve_released_at ? 'released' : d(x.reserve_release_at)}</div></td></tr>))}</tbody></table></div>)}
    <Pager sp={sp} tab="commissions" page={r.page} more={r.more} t={t} />
  </>);
}

async function Ranks({ affId, t }: { affId: number; t: TDict }) {
  const r = await Q.rankInfo(affId);
  const [lb, ach] = await Promise.all([r.cfg.leaderboardEnabled ? Q.leaderboard() : Promise.resolve([]), Q.achievements(affId)]);
  const n = r.next;
  const pq = n ? Math.min(100, Math.round((r.qual.qualified / Math.max(1, n.minQualified)) * 100)) : 100;
  const pp = n ? Math.min(100, Math.round((r.qual.personalSales / Math.max(1, n.minPersonalSales)) * 100)) : 100;
  return (<>
    <section className="card" style={{ display: 'grid', gap: 18, gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))' }}>
      <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}><div className="small mono">{t.rank}</div><RankBadge rank={r.current.rank} size="lg" />
        <div>{t.direct_rate}: <b className="mono" style={{ color: 'var(--gold)' }}>{pct(r.rate)}</b></div>
        <dl className="acc-kv"><dt>{t.invited}</dt><dd>{r.qual.invited}</dd><dt>{t.qualified}</dt><dd>{r.qual.qualified}</dd><dt>{t.pending_qual}</dt><dd>{r.qual.pending}</dd><dt>{t.active_aff}</dt><dd>{r.qual.active}</dd><dt>{t.personal_sales}</dt><dd>{r.qual.personalSales} (90d)</dd></dl></div>
      <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}><div className="small mono">{t.next_rank}</div>
        {n ? (<><RankBadge rank={n.rank} /><div className="small">{t.progress} · {n.minQualified} {t.qualified.toLowerCase()} — {r.qual.qualified}/{n.minQualified}</div><div className="aff-bar"><span style={{ width: `${pq}%` }} /></div>
          <div className="small">{t.or_personal} — {r.qual.personalSales}/{n.minPersonalSales}</div><div className="aff-bar"><span style={{ width: `${pp}%` }} /></div>
          <div className="small">{t.remaining}: {Math.max(0, n.minQualified - r.qual.qualified)} {t.qualified.toLowerCase()} {t.or_personal} {Math.max(0, n.minPersonalSales - r.qual.personalSales)}.</div></>) : <div>LEGEND — top rank reached.</div>}
        <p className="small" style={{ margin: 0 }}>Ranks are recalculated monthly and apply to future sales only. Invitations without genuine sales never count.</p></div>
    </section>
    <section className="aff-sec"><h2>{t.achievements}</h2><div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))' }}>
      {ach.map((x) => <div key={x.key} className={`aff-ach ${x.done ? 'on' : ''}`}><span className="dot">{x.done ? '✓' : ''}</span>{x.label}</div>)}</div></section>
    {r.cfg.leaderboardEnabled && <section className="aff-sec"><h2>{t.leaderboard} · {new Date().toISOString().slice(0, 7)}</h2>
      {lb.length === 0 ? <div className="aff-empty">{t.none}</div> : <div className="tblwrap"><table className="tbl"><thead><tr><th>#</th><th>Partner</th><th>{t.rank}</th><th>{t.sales}</th><th>{t.revenue}</th></tr></thead>
        <tbody>{lb.map((x, i) => <tr key={x.id} style={x.id === affId ? { background: '#E9F5FE' } : undefined}><td>{i + 1}</td><td><b>{x.public_name}</b></td><td><RankBadge rank={x.rank} /></td><td>{x.sales}</td><td className="mono">{eur(x.revenue)}</td></tr>)}</tbody></table></div>}
      <p className="small">Only partners who opted in are listed. Ranked by verified personal retail sales.</p></section>}
    <section className="aff-sec"><h2>{t.rank_history}</h2><div className="tblwrap"><table className="tbl"><tbody>{r.history.map((h, i) => <tr key={i}><td>{d(h.created_at)}</td><td>{h.from_rank || '—'} → <b>{h.to_rank}</b></td><td className="mono">{pct(h.rate_bps)}</td><td className="small">{h.basis}</td></tr>)}</tbody></table></div></section>
    <section className="aff-sec small">{RANKS.map((k) => { const x = r.cfg.ranks.find((y) => y.rank === k)!; return <span key={k} style={{ marginRight: 14 }}><RankBadge rank={k} /> {x.minQualified}+ / {x.minPersonalSales}+ · {pct(x.rateBps)}</span>; })}</section>
  </>);
}

async function Analytics({ affId, sp, t }: { affId: number; sp: SP; t: TDict }) {
  const r = Q.parseRange(sp);
  const a = await Q.analytics(affId, r);
  const conv = a.clicks.visitors ? (a.orders.paid / a.clicks.visitors) * 100 : 0;
  const refund = a.orders.paid ? (a.orders.refunded / a.orders.paid) * 100 : 0;
  const k = (label: string, v: string) => <div className="aff-kpi"><div className="k">{label}</div><div className="v">{v}</div></div>;
  return (<>
    <DateRange sp={sp} t={t} tab="analytics" />
    <div className="aff-kpis">{k(t.clicks, String(a.clicks.clicks))}{k(t.visitors, String(a.clicks.visitors))}{k(t.conversion, conv.toFixed(1) + '%')}{k(t.revenue, eur(a.orders.revenue))}{k(t.refund_rate, refund.toFixed(1) + '%')}</div>
    <section className="aff-sec card"><h2 style={{ fontSize: 17 }}>{t.clicks}</h2><BarChart data={a.clicksDaily.map((x) => ({ label: x.bucket, value: x.n }))} fmt={(v) => String(v)} color="#1E5EFF" empty={t.none} /></section>
    <div className="acc-grid aff-sec">
      <section className="card"><h2 style={{ fontSize: 17, marginBottom: 10 }}>{t.product_perf}</h2>{a.products.length === 0 ? <div className="aff-empty">{t.none}</div> :
        <table className="tbl"><tbody>{a.products.map((p) => <tr key={p.name}><td>{p.name}</td><td>{p.sales} {t.sales.toLowerCase()}</td><td className="mono">{eur(p.revenue)}</td><td className="mono" style={{ color: 'var(--gold)' }}>{eur(p.earned)}</td></tr>)}</tbody></table>}</section>
      <section className="card"><h2 style={{ fontSize: 17, marginBottom: 10 }}>{t.network_growth}</h2><BarChart data={a.growth.map((x) => ({ label: x.bucket + '-01', value: x.n }))} fmt={(v) => String(v)} height={140} empty={t.none} /></section>
      <section className="card"><h2 style={{ fontSize: 17, marginBottom: 10 }}>Campaigns</h2>{a.campaigns.length === 0 ? <div className="aff-empty">{t.none}</div> :
        <table className="tbl"><tbody>{a.campaigns.map((c) => <tr key={c.campaign}><td className="mono">{c.campaign}</td><td>{c.clicks}</td></tr>)}</tbody></table>}</section>
    </div>
  </>);
}

async function Wallet({ affId, sp, t }: { affId: number; sp: SP; t: TDict }) {
  const { balances } = await Q.overview(affId);
  const r = Q.parseRange(sp, 90);
  const rows = await Q.ledger(affId, r);
  const b = balances;
  const k = (label: string, v: number, gold = false) => <div className="aff-kpi"><div className="k">{label}</div><div className={`v ${gold ? 'g' : ''}`}>{eur(v)}</div></div>;
  return (<>
    <div className="aff-kpis">{k(t.available, b.available, true)}{k(t.pending, b.pending)}{k(t.reserved, b.reserved)}{k(t.frozen, b.frozen)}{k(t.processing, b.processing)}{k(t.withdrawn, b.withdrawn)}</div>
    {b.available < 0 && <div className="alert" style={{ marginTop: 14 }}>Your available balance is negative because a commission was reversed after it had been paid out. It will be recovered automatically from future earnings, as set out in the partner terms.</div>}
    <p className="small" style={{ marginTop: 12 }}>{t.reserved_note}</p>
    <section className="aff-sec"><h2>{t.ledger}</h2>
      <DateRange sp={sp} t={t} tab="wallet" extra={<a className="btn" href={`/affiliate/export?type=ledger&from=${r.from}&to=${r.to}`}>{t.download_csv}</a>} />
      {rows.length === 0 ? <div className="aff-empty">{t.none}</div> : <div className="tblwrap"><table className="tbl"><thead><tr><th>Date</th><th>Balance</th><th>Amount</th><th>Description</th></tr></thead>
        <tbody>{rows.map((x, i) => <tr key={i}><td className="mono" style={{ whiteSpace: 'nowrap' }}>{d(x.created_at)}</td><td>{x.account.split(':')[2]}</td><td className="mono" style={{ color: x.amount_cents < 0 ? '#C62833' : 'var(--green)' }}>{eur(x.amount_cents)}</td><td className="small">{x.memo}</td></tr>)}</tbody></table></div>}
    </section>
  </>);
}

async function Withdrawals({ affId, t, sp }: { affId: number; t: TDict; sp: SP }) {
  const [el, list] = await Promise.all([withdrawEligibility(affId), Q.withdrawals(affId)]);
  const all = ['EMAIL', 'KYC', '2FA', 'PAYOUT', 'PAYOUT_HOLD', 'RESTRICTED', 'MIN', 'OPEN_REQUEST'];
  return (<>
    <div className="acc-grid">
      <section className="card"><h2 style={{ fontSize: 17, marginBottom: 10 }}>{t.withdraw}</h2>
        <div className="aff-kpi" style={{ marginBottom: 12 }}><div className="k">{t.available}</div><div className="v g">{eur(el.available)}</div><div className="s">{t.min_withdrawal}: {eur(el.min)}</div></div>
        {el.ok ? (<form action={withdraw} style={{ display: 'grid', gap: 12 }}>
          <div><label htmlFor="amount">{t.withdraw_amount}</label><input id="amount" name="amount" inputMode="decimal" required defaultValue={(el.available / 100).toFixed(2)} /></div>
          <div><label htmlFor="code">{t.totp_code}</label><input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" required /></div>
          <button className="btn btn-red">{t.withdraw}</button>
          <p className="small" style={{ margin: 0 }}>Requests are reviewed manually during launch and paid on the payout day. Pending, reserved and frozen amounts cannot be withdrawn.</p></form>)
          : <p className="small">Complete the requirements to request a withdrawal.</p>}
        <p className="small" style={{ marginBottom: 0 }}>{t.locked_note} <a href="?tab=overview#locked">{t.locked_title} →</a></p>
      </section>
      <section className="card"><h2 style={{ fontSize: 17, marginBottom: 10 }}>{t.requirements}</h2>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>{all.map((k) => { const bad = el.reasons.includes(k); if (!bad && ['PAYOUT_HOLD', 'RESTRICTED', 'OPEN_REQUEST'].includes(k)) return null;
          return <li key={k} className="row" style={{ gap: 8 }}><span className={`b ${bad ? 'b-gray' : 'b-green'}`}>{bad ? '•' : '✓'}</span>{(t as Record<string, string>)['req_' + k]}</li>; })}</ul></section>
    </div>
    <section className="aff-sec"><h2>{t.history}</h2>{list.length === 0 ? <div className="aff-empty">{t.none}</div> :
      <div className="tblwrap"><table className="tbl"><thead><tr><th>{t.id}</th><th>Date</th><th>Amount</th><th>Destination</th><th>{t.status}</th><th></th></tr></thead>
        <tbody>{list.map((w) => <tr key={w.id}><td className="mono">{w.public_id}</td><td>{d(w.requested_at)}</td><td className="mono">{eur(w.amount_cents)}</td><td className="small">{w.destination_masked}</td>
          <td><span className={`b ${STATUS_CLS[w.status] || 'b-gray'}`}>{w.status.replace('_', ' ')}</span>{w.reason && <div className="small">{w.reason}</div>}{w.payout_ref && <div className="small mono">Ref: {w.payout_ref}</div>}</td>
          <td>{w.status === 'REQUESTED' && <form action={cancelWithdrawal}><input type="hidden" name="id" value={w.public_id} /><button className="btn btn-sm">{t.cancel}</button></form>}</td></tr>)}</tbody></table></div>}
      <a className="btn btn-sm" style={{ marginTop: 10 }} href="/affiliate/export?type=withdrawals">{t.download_csv}</a></section>
    {sp.err === 'code' && null}
  </>);
}

async function Marketing({ lang, t, link }: { lang: string; t: TDict; link: string }) {
  const rows = await Q.materials(lang);
  const list = rows.length ? rows : DEFAULT_MATERIALS.filter((m) => m.lang === lang || m.lang === 'all');
  const fill = (s: string | null) => (s || '').replaceAll('{LINK}', link);
  return (<>
    <section className="card"><h2 style={{ fontSize: 17, marginBottom: 8 }}>{t.materials_rules}</h2>
      <ul className="small" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>
        <li>Always disclose that you are an affiliate and may earn a commission.</li><li>Never promise or imply guaranteed trading profits or guaranteed income.</li>
        <li>Never use fake or edited results, screenshots or testimonials.</li><li>No spam, no impersonating Theonepercent, no paid ads using our brand without written approval.</li>
        <li>Never make recruitment-based income claims. Always include the risk disclaimer.</li></ul></section>
    <div className="aff-sec" style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))' }}>
      {list.map((m, i) => (<section key={i} className="card" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
        <div className="small mono">{m.kind}</div><b>{m.title}</b>
        {m.url && (/\.(png|jpe?g|svg|webp)$/i.test(m.url) ? <img src={m.url} alt={m.title} style={{ width: '100%', maxHeight: 200, objectFit: 'contain', background: '#F6F9FE', borderRadius: 12 }} /> : null)}
        {m.body && <pre style={{ whiteSpace: 'pre-wrap', margin: 0, font: '13px/1.55 Inter,sans-serif', color: '#2B3A57' }}>{fill(m.body)}</pre>}
        <div className="row" style={{ gap: 8 }}>{m.body && <CopyButton text={fill(m.body)} label={t.copy} done={t.copied} />}{m.url && <a className="btn btn-sm" href={m.url} download target="_blank" rel="noopener">Download</a>}</div>
      </section>))}
    </div>
  </>);
}

async function Support({ affId, t, status }: { affId: number; t: TDict; status: string }) {
  const [list, st] = await Promise.all([Q.appeals(affId), getSettings()]);
  const tg = (st.support_tg || '').replace(/^@/, '');
  return (<div className="acc-grid">
    <section className="card"><h2 style={{ fontSize: 17, marginBottom: 10 }}>{t.support_title}</h2>
      <p className="small">Account status: <b>{status.replace('_', ' ')}</b></p>
      {tg && <a className="btn" href={`https://t.me/${tg}`} target="_blank" rel="noopener noreferrer">Telegram @{tg}</a>}
      <p className="small" style={{ marginTop: 12 }}>For questions about a specific commission, include its ID (e.g. C-XXXX).</p></section>
    <section className="card"><h2 style={{ fontSize: 17, marginBottom: 10 }}>{t.appeal}</h2>
      <form action={appeal} style={{ display: 'grid', gap: 10 }}><label htmlFor="message">{t.appeal_msg}</label><textarea id="message" name="message" rows={5} minLength={10} maxLength={3000} required /><button className="btn btn-red" style={{ justifySelf: 'start' }}>{t.send}</button></form>
      {list.length > 0 && <ul className="small" style={{ paddingLeft: 16 }}>{list.map((x) => <li key={x.id}>{d(x.created_at)} · <b>{x.status}</b>{x.response ? ` — ${x.response}` : ''}</li>)}</ul>}</section>
  </div>);
}

async function Settings({ a, t, sp, email }: { a: NonNullable<Awaited<ReturnType<typeof Q.myAffiliate>>>; t: TDict; sp: SP; email: string }) {
  const sec = a.totp_enabled_at ? null : await one<{ totp_secret_enc: string | null }>('SELECT totp_secret_enc FROM affiliates WHERE id = $1', [a.id]);
  const secret = sp.setup2fa && sec?.totp_secret_enc ? open(sec.totp_secret_enc) : null;
  return (<div className="acc-grid">
    <section className="card"><h2 style={{ fontSize: 17, marginBottom: 12 }}>{t.settings_profile}</h2>
      <form action={saveProfile} style={{ display: 'grid', gap: 12 }}><div><label htmlFor="pn">{t.public_name}</label><input id="pn" name="public_name" defaultValue={a.public_name} minLength={2} maxLength={30} required /></div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 500 }}><input type="checkbox" name="leaderboard" defaultChecked={a.leaderboard_opt_in} style={{ width: 18, minHeight: 18 }} />{t.leaderboard_opt}</label>
        <button className="btn" style={{ justifySelf: 'start' }}>{t.save}</button></form>
      <p className="small">Terms accepted: version {a.terms_version}. Partner since {d(a.created_at)}.</p></section>
    <section className="card" id="security"><h2 style={{ fontSize: 17, marginBottom: 12 }}>{t.twofa}</h2>
      {a.totp_enabled_at ? (<><p><span className="b b-green">{t.twofa_on}</span> since {d(a.totp_enabled_at)}</p>
        <form action={disable2fa} className="aff-row"><div><label>{t.totp_code}</label><input name="code" inputMode="numeric" pattern="\d{6}" required /></div><button className="btn">{t.disable}</button></form></>)
        : secret ? (<div style={{ display: 'grid', gap: 12 }}><p className="small" style={{ margin: 0 }}>{t.twofa_setup}</p><QrCode text={otpauthUrl(secret, email)} />
          <div className="aff-link"><span style={{ flex: 1 }}>{secret.match(/.{1,4}/g)!.join(' ')}</span></div>
          <form action={confirm2fa} className="aff-row"><div><label>{t.totp_code}</label><input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" required /></div><button className="btn btn-red">{t.enable}</button></form></div>)
        : <form action={start2fa}><button className="btn btn-red">{t.enable}</button></form>}
    </section>
    <section className="card" id="kyc"><h2 style={{ fontSize: 17, marginBottom: 12 }}>{t.kyc}</h2>
      <p>Status: <span className={`b ${a.kyc_status === 'VERIFIED' ? 'b-green' : a.kyc_status === 'REJECTED' ? 'b-red' : a.kyc_status === 'PENDING' ? 'b-gold' : 'b-gray'}`}>{a.kyc_status}</span></p>
      {a.kyc_note && <p className="small">{a.kyc_note}</p>}
      {a.kyc_status !== 'VERIFIED' && a.kyc_status !== 'PENDING' && <form action={uploadKyc} style={{ display: 'grid', gap: 10 }}><label htmlFor="doc">{t.kyc_upload}</label>
        <FileField id="doc" name="doc" accept="image/jpeg,image/png,application/pdf" required /><button className="btn" style={{ justifySelf: 'start' }}>{t.upload}</button></form>}
      <p className="small">Documents are stored encrypted and used only to verify your identity for payouts.</p></section>
    <section className="card" id="payout"><h2 style={{ fontSize: 17, marginBottom: 12 }}>{t.payout}</h2>
      {a.payout_masked && <p>Current: <b className="mono">{a.payout_masked}</b>{a.payout_hold_until && new Date(a.payout_hold_until) > new Date() ? <span className="small"> · hold until {d(a.payout_hold_until)}</span> : null}</p>}
      {a.totp_enabled_at ? (<form action={savePayout} style={{ display: 'grid', gap: 10 }}>
        <div><label>{t.payout_method}</label><select name="method" defaultValue={a.payout_method || 'USDT_TRC20'}><option value="USDT_TRC20">USDT (TRC20)</option><option value="IBAN">Bank transfer (IBAN)</option></select></div>
        <div><label>{t.payout_value}</label><input name="value" required maxLength={60} autoComplete="off" /></div>
        <div><label>{t.totp_code}</label><input name="code" inputMode="numeric" pattern="\d{6}" required /></div>
        <button className="btn" style={{ justifySelf: 'start' }}>{t.save}</button><p className="small" style={{ margin: 0 }}>{t.payout_note}</p></form>)
        : <p className="small">{t.req_2FA}</p>}
    </section>
  </div>);
}

const dtm = (v: Date) => v.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dubai' }) + ' (Dubai)';
function LockCell({ c, t }: { c: Parameters<typeof Q.lockOf>[0]; t: TDict }) {
  const l = Q.lockOf(c);
  if (l.kind === 'NONE') return <span className="small">—</span>;
  return (<div style={{ minWidth: 180 }}>{l.until ? <b className="mono" style={{ fontSize: 12 }}>{dtm(l.until)}</b> : <b style={{ fontSize: 12 }}>—</b>}
    <div className="small">{(t as Record<string, string>)['lock_' + l.kind]}</div></div>);
}
async function Locked({ affId, t }: { affId: number; t: TDict }) {
  const rows = await Q.upcoming(affId);
  if (!rows.length) return null;
  const withDate = rows.map((r) => ({ r, l: Q.lockOf(r) })).sort((a, b) => (a.l.until?.getTime() ?? 9e15) - (b.l.until?.getTime() ?? 9e15));
  const total = rows.reduce((s, r) => s + r.amount_cents, 0);
  const next = withDate.find((x) => x.l.until);
  return (<section className="aff-sec card" id="locked">
    <div className="aff-h" style={{ marginBottom: 8 }}><h2 style={{ fontSize: 17 }}>{t.locked_title}</h2>
      <div className="small">{eur(total)}{next?.l.until ? ` · ${t.next_release}: ${dtm(next.l.until)}` : ''}</div></div>
    <p className="small" style={{ marginTop: 0 }}>{t.locked_note}</p>
    <div className="tblwrap"><table className="tbl"><thead><tr><th>{t.order}</th><th>{t.product}</th><th>{t.sale_date}</th><th>{t.amount}</th><th>{t.withdrawable_from}</th></tr></thead>
      <tbody>{withDate.map(({ r }) => <tr key={r.id}><td className="mono">#GG-{r.number}</td><td>{r.product} <span className="small">L{r.level}</span></td><td>{d(r.sale_at)}</td>
        <td className="mono"><b>{eur(r.amount_cents)}</b></td><td><LockCell c={r} t={t} /></td></tr>)}</tbody></table></div>
  </section>);
}
