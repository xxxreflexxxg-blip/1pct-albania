import { one } from '@/lib/db';
import { peekToken } from '@/lib/accounts';
import { activate } from '../actions';
import { AuthCard, PasswordFields, PW_ERR } from '../ui';

export default async function Page(props: { searchParams: Promise<{ token?: string; err?: string; next?: string }> }) {
  const sp = await props.searchParams;
  const t = await peekToken(sp.token || '', 'ACTIVATE');
  const c = t ? await one<{ email: string; name: string }>('SELECT email, name FROM customers WHERE id = $1', [t.customer_id]) : null;
  if (!t || !c) return (
    <AuthCard title="Link expired" sub="This link has expired or was already used. Links are single-use and time-limited for your security.">
      <a className="btn btn-red" href="/account/forgot" style={{ minHeight: 46 }}>Request a new link</a>
      <div className="acc-help"><a href="/account/login">Sign in</a></div>
    </AuthCard>
  );
  return (
    <AuthCard title="Activate your account" sub="Choose a password to finish setting up your account.">
      {sp.err && PW_ERR[sp.err] && <div className="alert" role="alert" style={{ margin: 0 }}>{PW_ERR[sp.err]}</div>}
      <form action={activate} style={{ display: 'grid', gap: 16 }}>
        <input type="hidden" name="token" value={sp.token} />
        <input type="hidden" name="next" value={sp.next || ''} />
        <div><label htmlFor="em">Account email</label><input id="em" value={c.email} readOnly autoComplete="username" /></div>
        <PasswordFields />
        <button className="btn btn-red" style={{ minHeight: 46 }}>Activate account</button>
      </form>
    </AuthCard>
  );
}
