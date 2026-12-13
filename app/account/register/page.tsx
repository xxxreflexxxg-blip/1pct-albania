import { redirect } from 'next/navigation';
import { getCustomer } from '@/lib/customer-session';
import { register } from '../actions';
import { AuthCard } from '../ui';

const ERR: Record<string, string> = { email: 'Enter a valid email address.', name: 'Enter your name.', wait: 'Too many attempts. Please try again in 15 minutes.', mail: 'Sign-up is temporarily unavailable. Please contact support.' };

export default async function Register(props: { searchParams: Promise<{ err?: string; next?: string; sent?: string; email?: string }> }) {
  const sp = await props.searchParams;
  const next = sp.next && sp.next.startsWith('/') && !sp.next.startsWith('//') ? sp.next : '/account';
  if (await getCustomer()) redirect(next);
  if (sp.sent) return (
    <AuthCard title="Check your email" sub="If this address can be registered, we have sent a confirmation link. Open it to verify your email and choose a password. The link is valid for 48 hours.">
      <div className="acc-help"><a href={`/account/login?next=${encodeURIComponent(next)}`}>Already have an account? Sign in</a></div>
    </AuthCard>
  );
  return (
    <AuthCard title="Create your account" sub="We will email you a secure link to confirm your address. No purchase needed.">
      {sp.err && ERR[sp.err] && <div className="alert" role="alert" style={{ margin: 0 }}>{ERR[sp.err]}</div>}
      <form action={register} style={{ display: 'grid', gap: 16 }}>
        <input type="hidden" name="next" value={next} />
        <div><label htmlFor="name">Full name</label><input id="name" name="name" autoComplete="name" required maxLength={80} /></div>
        <div><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" defaultValue={sp.email || ''} required /></div>
        <button className="btn btn-red" style={{ minHeight: 46 }}>Send confirmation link</button>
      </form>
      <div className="acc-help"><a href={`/account/login?next=${encodeURIComponent(next)}`}>Already have an account? Sign in</a></div>
    </AuthCard>
  );
}
