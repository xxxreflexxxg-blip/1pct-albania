import { requireOwner } from '@/lib/auth';
import { q } from '@/lib/db';
import { NETWORKS, NETWORK_INFO, getSettings, usdtAmount } from '@/lib/settings';
import { money } from '@/lib/format';
import { activateBot, newTgCode, saveSettings, unlinkTgGroup } from '../actions';
import { linkGroupCode, tg, tgEnabled } from '@/lib/telegram';
import { whopEnabled, whopWebhookEnabled } from '@/lib/whop';
import { emailEnabled } from '@/lib/terms-notify';
import { CANCEL_AFTER_HOURS } from '@/lib/cleanup';
import { headers } from 'next/headers';
import { runChecksNow } from '../actions';

export default async function Settings(props: { searchParams: Promise<{ ok?: string; err?: string; tg?: string; m?: string }> }) {
  const searchParams = await props.searchParams;
  await requireOwner();
  const st = await getSettings();
  const rate = Number(st.usdt_rate || '1');
  const robots = await q<{ name: string; price_cents: number }>('SELECT name, price_cents FROM robots WHERE active AND price_cents > 0 ORDER BY sort_order');
  const err = searchParams.err;
  const hasToken = tgEnabled();
  let hook: { url?: string; last_error_message?: string; pending_update_count?: number } | null = null;
  if (hasToken) { try { hook = await tg('getWebhookInfo', {}); } catch { hook = null; } }
  const hookOk = !!hook?.url && hook.url.endsWith('/api/telegram/webhook');
  const code = hasToken && hookOk && !st.tg_group_id ? await linkGroupCode() : st.tg_link_code;
  const bot = st.tg_bot_username;
  const hh = await headers();
  const host = hh.get('x-forwarded-host') || hh.get('host') || 'oneggbot.com';
  const site = `${hh.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https')}://${host}`;
  const whopRobots = await q<{ name: string; whop_plan_id: string | null; price_cents: number }>('SELECT name, whop_plan_id, price_cents FROM robots WHERE active AND price_cents > 0 ORDER BY sort_order');
  const ago = (ms: string | undefined) => { const n = Number(ms || 0); if (!n) return 'asnjëherë'; const m = Math.round((Date.now() - n) / 60000); return m < 1 ? 'tani' : m < 60 ? `${m} min më parë` : `${Math.round(m / 60)} orë më parë`; };
  const Dot = ({ on }: { on: boolean }) => <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 99, background: on ? '#7FE0A8' : '#5A6472', marginRight: 8 }} />;
  return (
    <>
      <div className="top"><div><h1>Cilësimet</h1><p className="sub">Në faqe shfaqen vetëm dy mënyra pagese, të dyja me konfirmim automatik: Whop (kartë) dhe USDT TRC20.</p></div></div>
      {searchParams.ok && <div className="ok">U ruajt.</div>}
      {err === 'rate' && <div className="alert">Kursi duhet të jetë një numër midis 0.5 dhe 2 (p.sh. 1.08).</div>}
      {err === 'biz' && <div className="alert">Company ID e Whop duhet të fillojë me biz_ (ngjit edhe gjithë adresën e dashboard-it, e nxjerr vetë).</div>}
      {err === 'tg' && <div className="alert">Username-i i Telegramit nuk duket i saktë (5–32 shkronja, numra ose _, p.sh. @OneGG_Support).</div>}
      {err && err !== 'rate' && err !== 'tg' && err !== 'biz' && <div className="alert">Adresa {NETWORK_INFO[err as keyof typeof NETWORK_INFO]?.label} nuk duket e saktë. Kontrolloje dhe provo përsëri.</div>}

      <form action={saveSettings} className="card" style={{ maxWidth: 900 }}>
        <h2 style={{ fontSize: 17, marginBottom: 6 }}>Portofolet USDT</h2>
        <p className="small" style={{ margin: '0 0 16px' }}>Kopjo adresën nga Binance / Trust Wallet për <strong>të njëjtin rrjet</strong>. Një adresë e gabuar ose rrjet i gabuar = paratë humbasin.</p>
        <div style={{ display: 'grid', gap: 14 }}>
          {NETWORKS.map((n) => (
            <div key={n}>
              <label htmlFor={n}>{NETWORK_INFO[n].label} <span className="small">{n !== 'TRC20' ? '· jo aktiv në faqe · ' : '· '}rrjeti {NETWORK_INFO[n].chain}{n === 'TRC20' ? ' · adresa fillon me T' : ' · adresa fillon me 0x'}</span></label>
              <input id={n} name={`wallet_${n}`} defaultValue={st[`wallet_${n}`] || ''} placeholder={n === 'TRC20' ? 'T…' : '0x…'} className="mono" style={{ fontFamily: 'JetBrains Mono, monospace' }} />
              {st[`wallet_${n}`] && <div className="small" style={{ marginTop: 4 }}><a href={NETWORK_INFO[n].addr(st[`wallet_${n}`])} target="_blank" rel="noopener">Shiko adresën te eksploruesi →</a></div>}
            </div>
          ))}
        </div>
        <h2 style={{ fontSize: 17, margin: '26px 0 6px' }}>Kursi EUR → USDT</h2>
        <p className="small" style={{ margin: '0 0 12px' }}>Çmimet janë në euro. Klienti sheh shumën në USDT = çmimi × kursi, e rrumbullakosur lart.</p>
        <div className="row" style={{ alignItems: 'end' }}>
          <div style={{ width: 180 }}><label htmlFor="rate">1 EUR =</label><input id="rate" name="usdt_rate" defaultValue={st.usdt_rate || '1.08'} inputMode="decimal" /></div>
          <span className="small" style={{ paddingBottom: 12 }}>USDT</span>
        </div>
        <div className="row small" style={{ marginTop: 12, gap: 16 }}>
          {robots.map((r) => <span key={r.name}>{r.name}: {money(r.price_cents)} → <strong className="mono">{usdtAmount(r.price_cents, rate)} USDT</strong></span>)}
        </div>
        <h2 style={{ fontSize: 17, margin: '26px 0 6px' }}>Whop</h2>
        <p className="small" style={{ margin: '0 0 12px' }}>Me Company ID, çdo porosi krijon vetë checkout-in në Whop me çmimin e robotit nga paneli. Nuk duhet plan ID. Te Whop hap dashboard-in: adresa lart përmban <span className="mono">biz_…</span>. Mund ta ngjitësh të gjithë adresën.</p>
        <div style={{ maxWidth: 420 }}><label htmlFor="whop_company_id">Whop Company ID</label><input id="whop_company_id" name="whop_company_id" defaultValue={process.env.WHOP_COMPANY_ID || st.whop_company_id || ''} placeholder="biz_XXXXXXXXXXXX" className="mono" style={{ fontFamily: 'JetBrains Mono, monospace' }} /></div>
        <h2 style={{ fontSize: 17, margin: '26px 0 6px' }}>Supporti në Telegram</h2>
        <p className="small" style={{ margin: '0 0 12px' }}>Pas pagesës, klienti shtyp "Shkruaji supportit" dhe i hapet biseda me këtë llogari, me mesazhin e parë gati: <span className="mono">Përshëndetje! Porosia ime: GG-1108 (GG BOT 10). Sapo dërgova pagesën.</span> Përdor një llogari të veçantë për biznesin, jo llogarinë personale.</p>
        <div style={{ maxWidth: 360 }}><label htmlFor="support_tg">Username i supportit</label><input id="support_tg" name="support_tg" defaultValue={st.support_tg ? '@' + st.support_tg : ''} placeholder="@OneGG_Support" /></div>
        {st.support_tg && <div className="small" style={{ marginTop: 6 }}><a href={`https://t.me/${st.support_tg}`} target="_blank" rel="noopener">Provo linkun: t.me/{st.support_tg} ↗</a></div>}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 18 }}><button className="btn btn-red">Ruaj</button></div>
      </form>
      <div id="verifikimi" className="card" style={{ maxWidth: 900, marginTop: 18 }}>
        <h2 style={{ fontSize: 17, marginBottom: 6 }}>Konfirmimi automatik i pagesave</h2>
        <p className="small" style={{ margin: '0 0 14px' }}>Porosia shënohet "Paguar" vetëm kur paratë kanë ardhur vërtet, jo nga një screenshot. Fotot e pagesës mbeten vetëm si ndihmë.</p>
        {searchParams.ok === 'checks' && <div className="ok">Kontrolli u bë.</div>}
        <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 16 }}>
          <li>
            <strong><Dot on={whopEnabled() && whopWebhookEnabled() && (!!(process.env.WHOP_COMPANY_ID || st.whop_company_id) || whopRobots.every((r) => r.whop_plan_id))} />Whop (kartë, Apple Pay etj.)</strong>
            <div className="small" style={{ marginTop: 4, display: 'grid', gap: 4 }}>
              <span><Dot on={whopEnabled()} />Çelësi API në Vercel: <span className="mono">WHOP_API_KEY</span> {whopEnabled() ? '· u gjet' : '· mungon (Whop → Developer → API keys, me lejet për checkout)'}</span>
              <span><Dot on={whopWebhookEnabled()} />Webhook në Vercel: <span className="mono">WHOP_WEBHOOK_SECRET</span> {whopWebhookEnabled() ? '· u gjet' : '· mungon'}</span>
              <span>Te Whop → Developer → <strong>Create webhook</strong>, vendos adresën <span className="mono" style={{ userSelect: 'all', color: '#F4F3F0' }}>{site}/api/whop/webhook</span> dhe zgjidh eventin <span className="mono">payment.succeeded</span>. Sekretin që të jep (ws_…) vendose në Vercel si <span className="mono">WHOP_WEBHOOK_SECRET</span>.</span>
              <span><Dot on={!!(process.env.WHOP_COMPANY_ID || st.whop_company_id)} />Company ID (biz_…): {process.env.WHOP_COMPANY_ID || st.whop_company_id ? <span className="mono">{process.env.WHOP_COMPANY_ID || st.whop_company_id}</span> : 'mungon (fusha "Whop" më sipër)'} · çmimet merren nga Robotët</span>
            </div>
          </li>
          <li>
            <strong><Dot on={!!st.wallet_TRC20} />USDT TRC20: kontroll automatik në blockchain</strong>
            <div className="small" style={{ marginTop: 4 }}>{st.wallet_TRC20 ? <>Çdo porosi merr shumë unike (p.sh. 594.37 USDT). Kur kjo shumë arrin te portofoli, porosia shënohet "Paguar" vetë. Kontrolli i fundit: {ago(st.trc20_checked_at)}.</> : 'Vendos adresën TRC20 më sipër.'} ERC20 dhe BEP20 kontrollohen me dorë te portofoli.</div>
          </li>
          <li>
            <strong><Dot on={emailEnabled()} />Email për njoftimin e aktivizimit (Terms Acceptance)</strong>
            <div className="small" style={{ marginTop: 4 }}>{emailEnabled() ? 'Aktiv: njoftimi me shkrim dërgohet automatikisht me email.' : <>Opsionale. Vendos në Vercel <span className="mono">RESEND_API_KEY</span> dhe <span className="mono">MAIL_FROM</span> (nga resend.com, me domain-in tuaj të verifikuar). Pa to, njoftimi dërgohet me dorë dhe koha regjistrohet te paneli.</>}</div>
          </li>
          <li>
            <strong><Dot on={true} />Pastrimi automatik</strong>
            <div className="small" style={{ marginTop: 4 }}>Porositë pa pagesë dhe pa foto anulohen vetë pas {CANCEL_AFTER_HOURS} orësh (FREE pas 14 ditësh). Nëse një pagesë TRC20 vjen më vonë, porosia rikthehet "Paguar" vetë. Pastrimi i fundit: {ago(st.cleanup_at)}.</div>
          </li>
        </ol>
        <form action={runChecksNow} style={{ marginTop: 14 }}><button className="btn btn-sm">Kontrollo tani</button></form>
      </div>
      <div id="telegram" className="card" style={{ maxWidth: 900, marginTop: 18 }}>
        <h2 style={{ fontSize: 17, marginBottom: 6 }}>Telegram: njoftime në grupin e stafit <span className="small">(opsionale)</span></h2>
        <p className="small" style={{ margin: '0 0 14px' }}>Nëse e aktivizon, çdo porosi e re hap një temë në grupin e stafit me të dhënat dhe <strong>foton e pagesës</strong>, që ta shihni menjëherë në Telegram. Klienti vazhdon t'i shkruajë direkt supportit (llogaria më sipër). Pa këtë pjesë, porositë dhe fotot i shihni vetëm te paneli.</p>
        {searchParams.tg === 'ok' && <div className="ok">Boti u aktivizua.</div>}
        {searchParams.tg === 'notoken' && <div className="alert">Mungon TELEGRAM_BOT_TOKEN në Vercel (hapi 1).</div>}
        {searchParams.tg === 'err' && <div className="alert">Telegrami ktheu gabim: {searchParams.m}</div>}
        <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 16 }}>
          <li>
            <strong><Dot on={hasToken} />Tokeni i botit në Vercel</strong>
            <div className="small" style={{ marginTop: 4 }}>{hasToken ? 'U gjet.' : <>Krijo botin te <a href="https://t.me/BotFather" target="_blank" rel="noopener">@BotFather</a> (/newbot), kopjo tokenin dhe vendose në Vercel → Settings → Environment Variables si <span className="mono">TELEGRAM_BOT_TOKEN</span>, pastaj Redeploy. Tokenin mos ia jep askujt.</>}</div>
          </li>
          <li>
            <strong><Dot on={hasToken && hookOk} />Aktivizo botin</strong>{bot && <span className="small"> · <a href={`https://t.me/${bot}`} target="_blank" rel="noopener">@{bot}</a></span>}
            <div className="small" style={{ marginTop: 4 }}>{hookOk ? `Aktiv${hook?.last_error_message ? ' · gabimi i fundit: ' + hook.last_error_message : ''}.` : 'Lidh botin me këtë faqe (bëje një herë, dhe përsërite nëse ndryshon domain-in).'}</div>
            {hasToken && <form action={activateBot} style={{ marginTop: 8 }}><button className={hookOk ? 'btn btn-sm' : 'btn btn-sm btn-red'}>{hookOk ? 'Riaktivizo' : 'Aktivizo botin'}</button></form>}
          </li>
          <li>
            <strong><Dot on={!!st.tg_group_id} />Grupi i supportit</strong>
            {st.tg_group_id ? (
              <div className="row" style={{ marginTop: 6, gap: 10, alignItems: 'center' }}>
                <span className="small">I lidhur: <strong>{st.tg_group_title || st.tg_group_id}</strong></span>
                <form action={unlinkTgGroup}><button className="btn btn-sm">Shkëput</button></form>
              </div>
            ) : (
              <div className="small" style={{ marginTop: 4, display: 'grid', gap: 4 }}>
                <span>a) Krijo një grup në Telegram (p.sh. "1% Support") dhe shto stafin.</span>
                <span>b) Te grupi: Edit → <strong>Topics</strong> → aktivizo.</span>
                <span>c) Shto botin{bot ? ` @${bot}` : ''} në grup dhe bëje <strong>Admin</strong> (me "Manage topics").</span>
                <span>d) Dërgo në grup këtë mesazh: {code ? <span className="mono" style={{ userSelect: 'all', padding: '2px 8px', borderRadius: 8, background: '#06080C', border: '1px solid #232B37', color: '#F4F3F0' }}>/lidh {code}</span> : <em>(aktivizo botin fillimisht)</em>}</span>
                {code && <form action={newTgCode}><button className="btn btn-sm" style={{ marginTop: 6 }}>Kod i ri</button></form>}
              </div>
            )}
          </li>
        </ol>
        <p className="small" style={{ margin: '16px 0 0' }}>Në temën e porosisë: <span className="mono">/paguar</span> konfirmon pagesën dhe njofton klientin · <span className="mono">/instaluar</span> mbyll instalimin · <span className="mono">/info</span> shfaq porosinë · mesazhet që nisin me <span className="mono">//</span> mbeten vetëm për stafin.</p>
      </div>
    </>
  );
}
