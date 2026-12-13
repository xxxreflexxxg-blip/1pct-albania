import { redirect } from 'next/navigation';
import { getCustomer } from '@/lib/customer-session';
import { ACCOUNT_EXISTS_MSG } from '@/lib/accounts';
import { login } from '../actions';
import { AuthCard } from '../ui';

const ERR: Record<string, string> = {
  '1': 'The email or password is incorrect.',
  locked: 'Too many failed attempts. For your security, sign-in is paused for 15 minutes.',
  pending: 'This account is not activated yet. Use the activation link we sent you, or request a new one below.',
  disabled: 'This account is disabled. Please contact support.',
};

export default async function Login(props: { searchParams: Promise<{ err?: string; email?: string; next?: string; notice?: string; out?: string }> }) {
  const sp = await props.searchParams;
  const next = sp.next && sp.next.startsWith('/') && !sp.next.startsWith('//') ? sp.next : '/account';
  if (await getCustomer()) redirect(next);
  return (
    <AuthCard title="Sign in" sub={sp.notice === 'exists' ? undefined : 'Access your purchases, robots and payment history.'}>
      {sp.notice === 'exists' && <div className="alert" role="alert" style={{ margin: 0 }}>{ACCOUNT_EXISTS_MSG}</div>}
      {sp.out && <div className="ok" style={{ margin: 0 }}>You have been signed out.</div>}
      {sp.err && ERR[sp.err] && <div className="alert" role="alert" style={{ margin: 0 }}>{ERR[sp.err]}</div>}
      <form action={login} style={{ display: 'grid', gap: 16 }}>
        <input type="hidden" name="next" value={next} />
        <div><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" defaultValue={sp.email || ''} required /></div>
        <div><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required /></div>
        <button className="btn btn-red" style={{ minHeight: 46 }}>Sign in</button>
      </form>
      <div className="acc-help"><a href={`/account/forgot${sp.email ? '?email=' + encodeURIComponent(sp.email) : ''}`}>Forgot password or activation link?</a><a href={`/account/register?next=${encodeURIComponent(next)}`}>Create account</a></div>
      <p className="small" style={{ margin: 0 }}>Buying a robot? Your account is created automatically after your first confirmed purchase.</p>
    </AuthCard>
  );
}
