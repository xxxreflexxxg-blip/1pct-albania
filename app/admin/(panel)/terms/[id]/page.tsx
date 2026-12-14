import Link from 'next/link';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { requireUser } from '@/lib/auth';
import { one } from '@/lib/db';
import { amt, dtDubai } from '@/lib/format';
import { getSettings } from '@/lib/settings';
import { ACCEPTANCE_SELECT, refundCalc, REFUND_WINDOW_HOURS, type Acceptance } from '@/lib/terms';
import { REFUND_LABEL, REFUND_TYPE_LABEL } from '@/lib/terms-ui';
import { activationMessage, emailEnabled } from '@/lib/terms-notify';
import { tgEnabled } from '@/lib/telegram';
import { PayBadge } from '@/components/ui';
import Countdown from '@/components/countdown';
import { confirmActivation, decideRefund, saveRefund, sendActivation } from '../actions';
import { siteUrl as canonicalSite } from '@/lib/site';

const ERR: Record<string, string> = {
  notpaid: 'Porosia nuk është e paguar: instalimi nuk mund të konfirmohet.', needslogin: 'Email-i i kësaj porosie i përket një llogarie ekzistuese: blerja dorëzohet vetëm pasi klienti të hyjë në llogari.', notactivated: 'Konfirmo fillimisht instalimin dhe aktivizimin.',
  nochannel: 'Nuk ka kanal automatik (email ose bot Telegram i lidhur me klientin). Dërgoje me dorë dhe regjistroje më poshtë.',
  confirm: 'Shëno kutinë që konfirmon se mesazhi u dërgua.', type: 'Zgjidh llojin e kërkesës.', date: 'Data e kërkesës nuk është e saktë.',
  amount: 'Shuma nuk është e saktë.', taxnote: 'Për taksat e pakthyeshme shkruaj dokumentin / arsyen.', norequest: 'Regjistro fillimisht kërkesën për rimbursim.',
  ineligible: 'Kërkesa vetëm për ndryshim mendjeje pas 72 orëve nuk aprovohet. Nëse është defekt, mosdorëzim ose e drejtë ligjore, ndrysho llojin.',
  manualamount: 'Për shqyrtim manual vendos shumën e rimbursimit.', decision: 'Vendim i pavlefshëm.', mode: 'Mënyrë e pavlefshme.',
};
const OK: Record<string, string> = { activated: 'Instalimi dhe aktivizimi u konfirmuan.', notified: 'Njoftimi me shkrim u regjistrua. Afati 72-orësh nisi nga koha e njoftimit.', refund: 'Kërkesa për rimbursim u ruajt.', decided: 'Vendimi u ruajt.' };

function dubaiLocalInput(d: Date) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)?.value || '00';
  return `${g('year')}-${g('month')}-${g('day')}T${g('hour') === '24' ? '00' : g('hour')}:${g('minute')}`;
}

export default async function TermsDetail(props: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const me = await requireUser();
  const { id } = await props.params;
  const sp = await props.searchParams;
  const a = await one<Acceptance>(`${ACCEPTANCE_SELECT} WHERE a.id = $1`, [Number(id)]);
  if (!a) notFound();
  const snap = await one<{ content: string }>('SELECT content FROM terms_snapshots WHERE sha256 = $1', [a.terms_sha256]);
  const terms = snap ? (JSON.parse(snap.content) as { version: string; date: string; source_sha256: string; en_html?: string; sq_html: string; ar_html: string }) : null;
  const c = refundCalc(a);
  const st = await getSettings();
  const site = canonicalSite();
  const preview = activationMessage(a, a.activation_notified_at ? new Date(a.activation_notified_at) : new Date(), site);
  const tgUser = a.customer_telegram.startsWith('@') ? a.customer_telegram.slice(1) : null;
  const autoAvailable = emailEnabled() || (!!a.telegram_chat_id && tgEnabled());
  const owner = me.role === 'OWNER';
  const H = (n: string, v: string | number) => <input type="hidden" name={n} value={v} />;
  const [rl, rc] = REFUND_LABEL[a.refund_status] || [a.refund_status, 'b-gray'];
  const errMsg = sp.err ? ERR[sp.err] || decodeURIComponent(sp.err) : null;

  return (
    <>
      <div className="top">
        <div>
          <Link href="/admin/terms" className="small">← Terms Acceptance</Link>
          <h1 style={{ marginTop: 6 }}>#GG-{a.number} · {a.product}</h1>
          <div className="row" style={{ marginTop: 8 }}><span className="b b-green">KUSHTET U PRANUAN ✓</span><span className="b b-gray">v{a.terms_version}</span><PayBadge s={a.payment_status} m={a.payment_method} by={a.paid_by} />{a.refund_status !== 'NONE' && <span className={'b ' + rc}>Rimbursim: {rl}</span>}</div>
        </div>
        <div className="row">
          <a className="btn" href={`/admin/print/terms/${a.id}`} target="_blank" rel="noopener">Eksporto PDF</a>
          <Link className="btn" href={`/admin/orders/${a.order_id}`}>Hap porosinë</Link>
        </div>
      </div>
      {sp.ok && OK[sp.ok] && <div className="ok">{OK[sp.ok]}</div>}
      {errMsg && <div className="alert">{errMsg}</div>}

      <div className="grid two">
        <div className="grid">
          <div className="card">
            <h2 style={{ fontSize: 17, marginBottom: 12 }}>1 · Instalimi dhe aktivizimi</h2>
            {a.installation_activated_at
              ? <p style={{ margin: 0 }}>✅ Konfirmuar më <strong>{dtDubai(a.installation_activated_at)}</strong></p>
              : a.payment_status === 'PAID'
                ? <form action={confirmActivation} className="row">{H('id', a.id)}<span className="small" style={{ flex: '1 1 260px' }}>Shtype pasi roboti të jetë instaluar dhe aktivizuar te klienti.</span><button className="btn btn-red">Konfirmo instalimin dhe aktivizimin</button></form>
                : <p className="small" style={{ margin: 0 }}>Porosia ende nuk është e paguar.</p>}
          </div>

          <div className="card">
            <h2 style={{ fontSize: 17, marginBottom: 6 }}>2 · Njoftimi me shkrim për klientin</h2>
            <p className="small" style={{ margin: '0 0 12px' }}>Afati 72-orësh për ndryshim mendjeje nis nga koha e këtij njoftimi (pika 4 e kushteve).</p>
            {a.activation_notified_at ? (
              <div style={{ display: 'grid', gap: 6 }}>
                <div>✅ Dërguar më <strong>{dtDubai(a.activation_notified_at, true)}</strong> · <span className="mono small">{a.activation_channel}</span></div>
                <details><summary className="small" style={{ cursor: 'pointer' }}>Shiko mesazhin e dërguar</summary><pre className="msg">{a.activation_message}</pre></details>
                {autoAvailable && <form action={sendActivation}>{H('id', a.id)}{H('mode', 'auto')}<button className="btn btn-sm">Ridërgo (afati nuk ndryshon)</button></form>}
              </div>
            ) : !a.installation_activated_at ? <p className="small" style={{ margin: 0 }}>Konfirmo fillimisht instalimin dhe aktivizimin.</p> : (
              <div style={{ display: 'grid', gap: 12 }}>
                <pre className="msg">{preview.subject}{'\n\n'}{preview.text}</pre>
                {autoAvailable
                  ? <form action={sendActivation}>{H('id', a.id)}{H('mode', 'auto')}<button className="btn btn-red">Dërgo njoftimin tani ({[emailEnabled() && 'email', a.telegram_chat_id && tgEnabled() && 'Telegram'].filter(Boolean).join(' + ')})</button></form>
                  : <p className="small" style={{ margin: 0 }}>Dërgimi automatik me email nuk është aktiv (shih Cilësimet: RESEND_API_KEY dhe MAIL_FROM). Dërgoje me dorë dhe regjistro kohën:</p>}
                <div className="row">
                  <a className="btn btn-sm" href={`mailto:${a.customer_email}?subject=${encodeURIComponent(preview.subject)}&body=${encodeURIComponent(preview.text)}`}>Hap email-in</a>
                  {tgUser && <a className="btn btn-sm" href={`https://t.me/${tgUser}`} target="_blank" rel="noopener">Hap Telegramin e klientit</a>}
                </div>
                <form action={sendActivation} className="row">
                  {H('id', a.id)}
                  <label htmlFor="ch" className="small" style={{ margin: 0 }}>Kanali</label>
                  <select id="ch" name="mode" defaultValue="manual_email" style={{ width: 'auto' }}><option value="manual_email">Email</option><option value="manual_telegram">Telegram</option></select>
                  <label className="row small" style={{ margin: 0, gap: 6, fontWeight: 500 }}><input type="checkbox" name="confirm" style={{ width: 16, minHeight: 16 }} /> E dërgova këtë mesazh tani</label>
                  <button className="btn btn-sm">Regjistro njoftimin e dërguar</button>
                </form>
              </div>
            )}
          </div>

          <div className="card">
            <h2 style={{ fontSize: 17, marginBottom: 12 }}>3 · Afati 72-orësh dhe rimbursimi</h2>
            <div className="row" style={{ gap: 14, marginBottom: 12 }}>
              <div><div className="small">Afati përfundon</div><strong>{c.deadline ? dtDubai(c.deadline) : 'Nis pas njoftimit'}</strong></div>
              {c.deadline && <div>{c.msLeft! > 0 ? <Countdown deadline={c.deadline.toISOString()} /> : <span className="b b-red">AFATI KALOI · ndryshimi i mendjes refuzohet</span>}</div>}
            </div>
            <table className="calc">
              <tbody>
                <tr><td>Shuma e paguar</td><td>{amt(c.paid, a.currency)}{a.crypto_amount ? <span className="small"> (paguar {Number(a.crypto_amount).toFixed(2)} USDT)</span> : null}</td></tr>
                <tr><td>Tarifa e instalimit 20% (pika 4)</td><td>{amt(c.fee, a.currency)}</td></tr>
                <tr><td>Zbritja që zbatohet ({REFUND_TYPE_LABEL[c.type] || c.type})</td><td>− {amt(c.deduction, a.currency)}</td></tr>
                <tr><td>Taksa ligjërisht të pakthyeshme (të dokumentuara)</td><td>− {amt(c.taxes, a.currency)}{a.refund_tax_note ? <div className="small">{a.refund_tax_note}</div> : null}</td></tr>
                <tr className="total"><td>Rimbursimi i mbetur</td><td>{c.refund != null ? amt(c.refund, a.currency) : 'Vendoset me dorë (shqyrtim)'}</td></tr>
              </tbody>
            </table>
            <p className={c.eligible === false ? 'alert' : 'small'} style={{ margin: '12px 0 0' }}>{c.eligible === true ? '✅ ' : c.eligible === false ? '⛔ ' : '🔎 '}{c.reason}</p>
            {a.refund_requested_at && <p className="small" style={{ margin: '8px 0 0' }}>Kërkesa e dërguar më {dtDubai(a.refund_requested_at)} · {REFUND_TYPE_LABEL[a.refund_type || ''] || a.refund_type}{a.refund_notes ? ` · ${a.refund_notes}` : ''}</p>}

            {owner ? (
              <>
                {a.refund_type && !['REFUNDED', 'REJECTED'].includes(a.refund_status) && (
                  <div className="card" style={{ marginTop: 16, border: '1px solid var(--gold, #0B8BD9)', display: 'grid', gap: 10 }}>
                    <strong style={{ fontSize: 16 }}>Klienti kërkoi rimbursim · {c.refund != null ? amt(c.refund, a.currency) : 'shuma me dorë'} për t’u kthyer</strong>
                    {c.eligible === false ? <p className="alert" style={{ margin: 0 }}>{c.reason}</p> : (
                      <p className="small" style={{ margin: 0 }}>1) Ktheji klientit <b>{c.refund != null ? amt(c.refund, a.currency) : 'shumën'}</b> {a.paid_by === 'WHOP' ? <>te <a href="https://whop.com/dashboard" target="_blank" rel="noreferrer">Whop → Payments → Refund</a></> : 'nga portofoli yt (USDT)'}. 2) Kliko “Prano rimbursimin”. Shitja shënohet REFUNDED, komisioni i partnerit anulohet dhe klienti njoftohet.</p>)}
                    <div className="row" style={{ gap: 8 }}>
                      <form action={decideRefund}>{H('id', a.id)}{H('decision', 'REFUNDED')}<button className="btn btn-red" data-decision="REFUNDED" disabled={c.eligible === false || (c.manual && a.refund_manual_cents == null)}>✓ Prano rimbursimin</button></form>
                      <form action={decideRefund}>{H('id', a.id)}{H('decision', 'REJECTED')}<button className="btn" data-decision="REJECTED">✕ Refuzo</button></form>
                    </div>
                  </div>
                )}
                {a.refund_status === 'REFUNDED' && <p style={{ marginTop: 16 }}><span className="b b-green">✓ RIMBURSUAR</span> <span className="small">{a.refund_decided_at ? dtDubai(a.refund_decided_at) : ''}</span></p>}
                {a.refund_status === 'REJECTED' && <div className="row" style={{ marginTop: 16, gap: 8 }}><span className="b b-red">Refuzuar</span><form action={decideRefund}>{H('id', a.id)}{H('decision', 'REFUNDED')}<button className="btn btn-sm" disabled={c.eligible === false}>Prano gjithsesi</button></form></div>}
                <details style={{ marginTop: 16 }}>
                  <summary className="small" style={{ cursor: 'pointer' }}>{a.refund_type ? 'Ndrysho detajet (taksa, defekt, shuma me dorë)' : 'Regjistro me dorë një kërkesë për rimbursim'}</summary>
                <form action={saveRefund} className="form" style={{ marginTop: 16 }}>
                  {H('id', a.id)}
                  <div><label htmlFor="rt">Lloji i kërkesës</label>
                    <select id="rt" name="refund_type" defaultValue={a.refund_type || (a.installation_activated_at ? 'CHANGE_OF_MIND' : 'BEFORE_WORK')}>
                      {Object.entries(REFUND_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select></div>
                  <div><label htmlFor="rr">Kërkesa u dërgua më (ora e Dubait)</label><input id="rr" name="refund_requested_at" type="datetime-local" defaultValue={dubaiLocalInput(a.refund_requested_at ? new Date(a.refund_requested_at) : new Date())} required /></div>
                  <div><label htmlFor="rx">Taksa të pakthyeshme ({a.currency})</label><input id="rx" name="refund_taxes" inputMode="decimal" defaultValue={a.refund_taxes_cents ? (a.refund_taxes_cents / 100).toFixed(2) : ''} placeholder="0.00" /></div>
                  <div><label htmlFor="rn">Dokumenti i taksës (nr. fature / arsyeja)</label><input id="rn" name="refund_tax_note" defaultValue={a.refund_tax_note || ''} /></div>
                  <div><label htmlFor="rw">Vlera e punës së kryer ({a.currency}, vetëm “puna ka nisur”)</label><input id="rw" name="refund_work" inputMode="decimal" defaultValue={a.refund_work_cents != null ? (a.refund_work_cents / 100).toFixed(2) : ''} placeholder="maks. 20%" /></div>
                  <div><label htmlFor="rm">Shuma e rimbursimit ({a.currency}, vetëm shqyrtim manual)</label><input id="rm" name="refund_manual" inputMode="decimal" defaultValue={a.refund_manual_cents != null ? (a.refund_manual_cents / 100).toFixed(2) : ''} /></div>
                  <div style={{ gridColumn: '1 / -1' }}><label htmlFor="rno">Shënime / provat</label><textarea id="rno" name="refund_notes" rows={2} defaultValue={a.refund_notes || ''} /></div>
                  <div style={{ gridColumn: '1 / -1' }} className="row"><button className="btn btn-red">Ruaj kërkesën dhe llogarit</button></div>
                </form>
                </details>
              </>
            ) : <p className="small" style={{ margin: '12px 0 0' }}>Rimbursimet i menaxhon owner-i.</p>}
          </div>
        </div>

        <div className="grid" style={{ alignContent: 'start' }}>
          <div className="card">
            <h2 style={{ fontSize: 17, marginBottom: 12 }}>Regjistri i pranimit</h2>
            <dl className="dl">
              <dt>Klienti</dt><dd>{a.customer_name}</dd>
              <dt>Email</dt><dd>{a.customer_email}</dd>
              <dt>Produkti</dt><dd>{a.product}</dd>
              <dt>Porosia</dt><dd className="mono">GG-{a.number} (id {a.order_id})</dd>
              <dt>Shuma</dt><dd>{amt(a.amount_cents, a.currency)}{a.crypto_amount ? ` · ${Number(a.crypto_amount).toFixed(2)} USDT` : ''} · {a.payment_method}</dd>
              <dt>Pranuar më</dt><dd>{dtDubai(a.accepted_at, true)}<div className="small mono">{new Date(a.accepted_at).toISOString()}</div></dd>
              <dt>Konfirmimi</dt><dd>{a.accepted ? 'Po: kutia u shënua para pagesës' : 'Jo'}</dd>
              <dt>Versioni</dt><dd>{a.terms_version}{terms ? ` · ${terms.date}` : ''}</dd>
              <dt>Kopja (SHA-256)</dt><dd className="mono small" style={{ wordBreak: 'break-all' }}>{a.terms_sha256}</dd>
              <dt>IP · gjuha</dt><dd className="small">{a.client_ip || '—'} · {a.page_language || '—'}</dd>
              <dt>Shfletuesi</dt><dd className="small" style={{ wordBreak: 'break-word' }}>{a.user_agent || '—'}</dd>
              <dt>Pagesa</dt><dd className="small">{a.payment_status}{a.paid_by ? ` · ${a.paid_by}` : ''}{a.payment_ref ? <div className="mono" style={{ wordBreak: 'break-all' }}>{a.payment_ref}</div> : null}{a.paid_at ? <div>{dtDubai(a.paid_at)}</div> : null}</dd>
              <dt>Instaluar</dt><dd className="small">{dtDubai(a.installation_activated_at)}</dd>
              <dt>Njoftuar</dt><dd className="small">{dtDubai(a.activation_notified_at)}</dd>
            </dl>
          </div>
          <div className="card">
            <h2 style={{ fontSize: 15, marginBottom: 8 }}>Teksti që pa dhe pranoi klienti</h2>
            <p className="small" style={{ margin: '0 0 8px', color: '#2B3A57' }}>{a.notice_text}</p>
            <p style={{ margin: 0, fontSize: 13 }}>☑ {a.checkbox_text}</p>
          </div>
        </div>
      </div>

      <details className="card" style={{ marginTop: 18 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Shiko kushtet e sakta të pranuara (versioni {a.terms_version})</summary>
        {terms ? (
          <div className="snap">
            {terms.en_html && <section lang="en" dangerouslySetInnerHTML={{ __html: terms.en_html }} />}
            <section lang="sq" dangerouslySetInnerHTML={{ __html: terms.sq_html }} />
            <section lang="ar" dir="rtl" dangerouslySetInnerHTML={{ __html: terms.ar_html }} />
          </div>
        ) : <p className="alert">Kopja e kushteve nuk u gjet.</p>}
      </details>
      <p className="small" style={{ marginTop: 10 }}>Afati: {REFUND_WINDOW_HOURS} orë të njëpasnjëshme, përfshirë fundjavat, sipas orës së Dubait (UTC+4).</p>
    </>
  );
}
