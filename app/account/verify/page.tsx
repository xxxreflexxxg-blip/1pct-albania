import { peekToken } from '@/lib/accounts';
import { verifyEmail } from '../actions';
import { AuthCard } from '../ui';

// Vërtetimi bëhet me buton (POST), që skanerët e email-it që hapin linket të mos e konsumojnë tokenin.
export default async function Verify(props: { searchParams: Promise<{ token?: string; err?: string }> }) {
  const sp = await props.searchParams;
  const ok = !sp.err && (await peekToken(sp.token || '', 'VERIFY'));
  if (!ok) return (<AuthCard title="Link expired" sub="This verification link has expired or was already used. Request a new one from your account."><a className="btn btn-red" href="/account">Go to my account</a></AuthCard>);
  return (
    <AuthCard title="Verify your email" sub="Confirm that this email address belongs to you.">
      <form action={verifyEmail}><input type="hidden" name="token" value={sp.token} /><button className="btn btn-red" style={{ minHeight: 46, width: '100%' }}>Verify email</button></form>
    </AuthCard>
  );
}
