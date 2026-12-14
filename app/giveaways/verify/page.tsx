import { verifyEntry } from '@/lib/giveaways';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Confirm your entry — 1% Albania', robots: { index: false, follow: false } };

export default async function Verify(props: { searchParams: Promise<{ t?: string }> }) {
  const r = await verifyEntry(String((await props.searchParams).t || ''));
  return (
    <div className="gw-wrap" style={{ padding: '80px 0 20px', display: 'grid', placeItems: 'center' }}>
      <div className="gw-panel" style={{ maxWidth: 480, width: '100%', textAlign: 'center' }}>
        {r.ok ? (<>
          <div style={{ fontSize: 56 }}>🎉</div>
          <h1 style={{ fontSize: 28 }}>Entry confirmed!</h1>
          <p style={{ margin: 0, color: '#2B3A57' }}>Your ticket is active and takes part in the draw. Good luck!</p>
          <div className="gw-ticket"><small>YOUR TICKET</small><b>{r.ticket}</b></div>
          <a className="gw-btn block" href={`/giveaways/${r.slug}`}>Back to the giveaway</a>
        </>) : (<>
          <div style={{ fontSize: 48 }}>⚠️</div>
          <h1 style={{ fontSize: 26 }}>{r.late ? 'Registrations are closed' : 'Link not valid'}</h1>
          <p style={{ margin: 0, color: '#2B3A57' }}>{r.late ? 'This giveaway closed before your email was confirmed, so this entry is not part of the draw.' : 'This confirmation link is invalid or has already been used.'}</p>
          <a className="gw-btn ghost block" href={r.slug ? `/giveaways/${r.slug}` : '/giveaways'}>See giveaways</a>
        </>)}
      </div>
    </div>
  );
}
