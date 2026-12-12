import { forgot } from '../actions';
import { AuthCard } from '../ui';

export default async function Forgot(props: { searchParams: Promise<{ sent?: string; email?: string }> }) {
  const sp = await props.searchParams;
  return (
    <AuthCard title="Reset your password" sub="We will send a secure, time-limited link to the email or Telegram connected to your account. It also works if you never received your activation link.">
      {sp.sent ? <div className="ok" style={{ margin: 0 }}>If an account exists for that email, a link is on its way. It expires in 60 minutes (activation links in 48 hours). Check your spam folder too.</div> : null}
      <form action={forgot} style={{ display: 'grid', gap: 16 }}>
        <div><label htmlFor="email">Account email</label><input id="email" name="email" type="email" autoComplete="username" defaultValue={sp.email || ''} required /></div>
        <button className="btn btn-red" style={{ minHeight: 46 }}>Send link</button>
      </form>
      <div className="acc-help"><a href="/account/login">Back to sign in</a></div>
    </AuthCard>
  );
}
