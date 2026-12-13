import { redirect } from 'next/navigation';
import { getCustomer } from '@/lib/customer-session';
import { one } from '@/lib/db';
import { getConfig, AFF_TERMS_VERSION } from '@/lib/aff/config';
import { sponsorForCustomer } from '@/lib/aff/engine';
import { cookies } from 'next/headers';
import { requestVerify } from '../../account/actions';
import { join } from '../actions';

const ERR: Record<string, string> = { terms: 'Please accept the partner terms and the marketing rules.', name: 'Choose a public name of 2–30 characters (no emails or links).',
  verify_email: 'Please verify your email first.', closed: 'The partner program is not accepting new partners right now.', account: 'Your account is not active.' };

export default async function Join(props: { searchParams: Promise<{ err?: string }> }) {
  const sp = await props.searchParams;
  const c = await getCustomer();
  if (!c) redirect('/account/register?next=/affiliate/join');
  const existing = await one('SELECT 1 FROM affiliates WHERE customer_id = $1', [c.id]);
  if (existing) redirect('/affiliate/dashboard');
  const cfg = await getConfig();
  const sp2 = await sponsorForCustomer(c.id, (await cookies()).get('gg_vid')?.value || null);
  const sponsor = sp2 ? await one<{ public_name: string }>('SELECT public_name FROM affiliates WHERE id = $1', [sp2.affiliate_id]) : null;
  return (
    <main className="acc-auth"><div className="card" style={{ maxWidth: 560 }}>
      <div><div className="small mono">THE 1% PARTNERS</div><h1>Become a partner</h1><p className="sub" style={{ marginTop: 6 }}>Free to join. Approval is instant for ordinary applications.</p></div>
      {!cfg.programEnabled && <div className="alert" style={{ margin: 0 }}>{ERR.closed}</div>}
      {sp.err && ERR[sp.err] && <div className="alert" role="alert" style={{ margin: 0 }}>{ERR[sp.err]}</div>}
      {!c.email_verified_at ? (<>
        <div className="alert" style={{ margin: 0 }}>A verified email is required to join. We will send a verification link to {c.email}.</div>
        <form action={requestVerify}><button className="btn btn-red" style={{ minHeight: 46, width: '100%' }}>Send verification link</button></form>
      </>) : (
        <form action={join} style={{ display: 'grid', gap: 16 }}>
          <div><label htmlFor="public_name">Public partner name</label><input id="public_name" name="public_name" required minLength={2} maxLength={30} defaultValue={c.name.split(' ')[0]} />
            <div className="acc-hint">Shown to partners you invite and on the leaderboard (if you opt in). Never your email.</div></div>
          <div className="small">{sponsor ? <>Invited by <b>{sponsor.public_name}</b>. This sponsor becomes permanent once you join.</> : 'No invitation detected — you will join without a sponsor.'}</div>
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontWeight: 500 }}><input type="checkbox" name="terms" required style={{ width: 18, minHeight: 18, marginTop: 3 }} />
            <span>I have read and accept the <a href="/affiliate#terms" target="_blank" rel="noopener">Affiliate Terms &amp; Conditions</a> (version {AFF_TERMS_VERSION}).</span></label>
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontWeight: 500 }}><input type="checkbox" name="marketing" required style={{ width: 18, minHeight: 18, marginTop: 3 }} />
            <span>I agree to the marketing rules: I will disclose my affiliate relationship and never promise guaranteed profits or income, use fake results, spam, or impersonate Theonepercent.</span></label>
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontWeight: 500 }}><input type="checkbox" name="leaderboard" style={{ width: 18, minHeight: 18, marginTop: 3 }} />
            <span>Show my public name on the monthly leaderboard (optional).</span></label>
          <button className="btn btn-red" style={{ minHeight: 46 }} disabled={!cfg.programEnabled}>Join and open my dashboard</button>
          <p className="small" style={{ margin: 0 }}>No purchase, fee or recruitment payment is required. Commission is earned only on genuine verified sales.</p>
        </form>
      )}
    </div></main>
  );
}
