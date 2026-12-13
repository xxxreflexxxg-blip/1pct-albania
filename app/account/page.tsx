import { redirect } from 'next/navigation';
import { getCustomer } from '@/lib/customer-session';
import { unclaimedCount } from '@/lib/accounts';
import { botUsername, tgEnabled } from '@/lib/telegram';
import { emailEnabled } from '@/lib/terms-notify';
import { customerOrders, INSTALL_UI, money, STATUS_UI, transactions, when } from '@/lib/customer-data';
import { changePassword, connectTelegram, requestVerify, updateName } from './actions';
import { PasswordFields, PW_ERR } from './ui';
import { RefundCountdown } from './refund-box';

const MSG: Record<string, [string, 'ok' | 'alert']> = {
  pw: ['Your password was updated. Other devices have been signed out.', 'ok'], name: ['Your name was updated.', 'ok'],
  verified: ['Your email is verified. Purchases made with it are now in your account.', 'ok'], verifysent: ['We sent a verification link to your email. It is valid for 24 hours.', 'ok'],
  verifyoff: ['Email delivery is not available right now. Please contact support.', 'alert'], verifywait: ['Please wait a few minutes before requesting another link.', 'alert'],
  tgoff: ['Telegram connection is not available right now.', 'alert'],
};

export default async function Dashboard(props: { searchParams: Promise<{ msg?: string; pwerr?: string; nameerr?: string; welcome?: string }> }) {
  const sp = await props.searchParams;
  const me = await getCustomer();
  if (!me) redirect('/account/login?next=/account');
  const orders = await customerOrders(me.id);
  const txs = transactions(orders);
  const owned = orders.filter((o) => o.payment_status === 'PAID');
  const pendingOrders = orders.filter((o) => o.payment_status === 'PENDING');
  const unclaimed = me.email_verified_at ? 0 : await unclaimedCount(me.email);
  const tgOn = tgEnabled() && !!(await botUsername());
  const m = sp.msg ? MSG[sp.msg] : null;
  const pwErr = sp.pwerr ? (sp.pwerr === 'current' ? 'Your current password is incorrect.' : sp.pwerr === 'locked' ? 'Too many attempts. Try again in 15 minutes.' : PW_ERR[sp.pwerr]) : null;
  const spent = orders.filter((o) => o.payment_status === 'PAID').reduce((s, o) => s + o.amount_cents, 0);

  return (
    <main className="acc-main">
      <div className="acc-h">
        <div><div className="small mono">MY ACCOUNT</div><h1>Hello, {me.name.split(' ')[0]}</h1><p className="sub">Your robots, access and complete payment history.</p></div>
        <a className="btn btn-red" href="/robot">Browse robots</a>
      </div>
      {sp.welcome && <div className="ok">Your account is active. Welcome to 1% Albania.</div>}
      {m && <div className={m[1]}>{m[0]}</div>}
      {unclaimed > 0 && <div className="alert">We found {unclaimed} paid purchase{unclaimed > 1 ? 's' : ''} made with {me.email}. Verify your email to add {unclaimed > 1 ? 'them' : 'it'} to this account.</div>}

      <div className="acc-grid acc-kpis">
        <div className="card kpi"><div className="k">Active robots</div><div className="v">{owned.length}</div><div className="s">with confirmed payment</div></div>
        <div className="card kpi"><div className="k">Transactions</div><div className="v">{txs.length}</div><div className="s">{pendingOrders.length ? `${pendingOrders.length} awaiting payment` : 'all up to date'}</div></div>
        <div className="card kpi"><div className="k">Total paid</div><div className="v">{money(spent)}</div><div className="s">member since {new Date(me.created_at).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</div></div>
      </div>

      <section className="acc-sec" id="robots">
        <h2>My robots & access</h2>
        {owned.length === 0 && <div className="card small">No active robots yet. {pendingOrders.length ? 'Your access appears here as soon as your payment is confirmed.' : <a href="/robot">Explore the collection →</a>}</div>}
        {owned.map((o) => (
          <a key={o.id} href={`/account/transactions/${o.number}#refund`} className="acc-bot" style={{ color: 'inherit' }}>
            <span className="acc-ic">GG</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="nm">{o.robot}</div>
              <div className="small">Order #GG-{o.number} · purchased {when(o.paid_at)}{o.mt5_id ? ` · MT5 ${o.mt5_id}` : ''}</div>
              <span className={`b ${o.install_status === 'DONE' ? 'b-green' : 'b-blue'}`} style={{ marginTop: 8 }}>{o.activation_notified_at ? 'Active' : INSTALL_UI[o.install_status]}</span>
              {o.activation_notified_at && (o.refund_status ?? 'NONE') === 'NONE' && Date.now() < new Date(o.activation_notified_at).getTime() + 72 * 3600_000 &&
                <span className="small" style={{ marginLeft: 8 }}>Refund period: <RefundCountdown deadline={new Date(new Date(o.activation_notified_at).getTime() + 72 * 3600_000).toISOString()} compact /> · <u>Request a refund</u></span>}
            </div>
          </a>
        ))}
      </section>

      <section className="acc-sec" id="transactions">
        <h2>Transaction history</h2>
        {txs.length === 0 ? <div className="card small">No transactions yet.</div> : (<>
          <div className="tblwrap acc-txwrap"><table className="tbl acc-tx"><thead><tr><th>Date</th><th>Product</th><th>Type</th><th>Method</th><th>Amount</th><th>Status</th><th></th></tr></thead>
            <tbody>{txs.map((t) => (
              <tr key={t.key}><td className="mono" style={{ whiteSpace: 'nowrap' }}>{when(t.at)}</td><td><a href={`/account/transactions/${t.number}`}>{t.product}</a><div className="small">#GG-{t.number}</div></td>
                <td>{t.type === 'PURCHASE' ? 'Purchase' : 'Refund'}</td><td>{t.method}</td><td className="mono" style={{ whiteSpace: 'nowrap' }}>{money(t.amount_cents, t.currency)}</td>
                <td><span className={`b ${STATUS_UI[t.status].cls}`}>{STATUS_UI[t.status].label}</span></td><td><a className="btn btn-sm" href={`/account/transactions/${t.number}`}>Details</a></td></tr>
            ))}</tbody></table></div>
          <div className="acc-cards">{txs.map((t) => (
            <a key={t.key} className="acc-card" href={`/account/transactions/${t.number}`}>
              <div className="r"><b>{t.product}</b><span className="mono">{money(t.amount_cents, t.currency)}</span></div>
              <div className="r small"><span>{t.type === 'PURCHASE' ? 'Purchase' : 'Refund'} · {t.method}</span><span className={`b ${STATUS_UI[t.status].cls}`}>{STATUS_UI[t.status].label}</span></div>
              <div className="small mono">{when(t.at)} · #GG-{t.number}</div>
            </a>))}</div>
        </>)}
      </section>

      <div className="acc-grid acc-sec">
        <section className="card" id="profile">
          <h2 style={{ fontSize: 18, marginBottom: 14 }}>Personal information</h2>
          {sp.nameerr && <div className="alert">Please enter a name between 2 and 80 characters.</div>}
          <form action={updateName} style={{ display: 'grid', gap: 14 }}>
            <div><label htmlFor="name">Full name</label><input id="name" name="name" defaultValue={me.name} maxLength={80} required /></div>
            <div><label htmlFor="em">Email</label><div className="acc-lock"><input id="em" value={me.email} readOnly aria-readonly="true" /></div>
              <div className="acc-hint">{me.email_verified_at ? '✓ Verified · ' : ''}Your email cannot be changed. If it is wrong, contact support for a verified correction.</div></div>
            <button className="btn" style={{ justifySelf: 'start' }}>Save name</button>
          </form>
          {!me.email_verified_at && emailEnabled() && <form action={requestVerify} style={{ marginTop: 12 }}><button className="btn btn-sm">Verify my email</button></form>}
          <dl className="acc-kv" style={{ marginTop: 18 }}>
            <dt>Telegram</dt><dd>{me.telegram_chat_id ? <>Connected{me.telegram_username ? ` (${me.telegram_username})` : ''}</> : 'Not connected'}
              {tgOn && <form action={connectTelegram} style={{ marginTop: 8 }}><button className="btn btn-sm">{me.telegram_chat_id ? 'Reconnect Telegram' : 'Connect Telegram'}</button></form>}</dd>
            <dt>Last sign-in</dt><dd>{when(me.last_login_at)}</dd>
          </dl>
        </section>
        <section className="card" id="security">
          <h2 style={{ fontSize: 18, marginBottom: 14 }}>Password</h2>
          {pwErr && <div className="alert" role="alert">{pwErr}</div>}
          <form action={changePassword} style={{ display: 'grid', gap: 14 }}>
            <input type="email" value={me.email} autoComplete="username" readOnly hidden />
            <div><label htmlFor="current">Current password</label><input id="current" name="current" type="password" autoComplete="current-password" required /></div>
            <PasswordFields />
            <button className="btn btn-red" style={{ justifySelf: 'start' }}>Change password</button>
          </form>
          <p className="small" style={{ marginTop: 12 }}>Forgot it? <a href={`/account/forgot?email=${encodeURIComponent(me.email)}`}>Send a reset link</a>.</p>
        </section>
      </div>
    </main>
  );
}
