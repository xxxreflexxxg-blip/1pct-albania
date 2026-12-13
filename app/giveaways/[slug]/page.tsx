import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { bannerUrl, money, participantCount, phaseOf, prizesLabel, prizesOf, publicBySlug, publicWinners, totalWinners } from '@/lib/giveaways';
import { Countdown, CopyLink, JoinGiveaway, LiveCount } from '../ui';
import { Badge, joinBlock, PrizeList, WinnerList } from '../parts';

export const dynamic = 'force-dynamic';
const SITE = 'https://www.oneggbot.com';
const dt = (v: string) => new Date(v).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' (Dubai)';

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const g = await publicBySlug((await props.params).slug);
  if (!g) return { title: 'Giveaway not found — 1% Albania', robots: { index: false } };
  const img = bannerUrl(g) ? SITE + bannerUrl(g) : SITE + '/og/home.jpg';
  const desc = `Win ${prizesLabel(await prizesOf(g.id)) || g.prize_name}. Free to enter, one ticket per person, equal chances.`;
  return {
    title: `${g.title} — Giveaway | 1% Albania`, description: desc,
    alternates: { canonical: `${SITE}/giveaways/${g.slug}` },
    openGraph: { title: g.title, description: desc, url: `${SITE}/giveaways/${g.slug}`, images: [img], type: 'website' },
    twitter: { card: 'summary_large_image', title: g.title, description: desc, images: [img] },
  };
}

export default async function GiveawayPage(props: { params: Promise<{ slug: string }> }) {
  const g = await publicBySlug((await props.params).slug);
  if (!g) notFound();
  const ph = phaseOf(g);
  const [count, winners, prizes] = await Promise.all([participantCount(g.id), ['COMPLETED', 'ARCHIVED'].includes(g.status) ? publicWinners(g.id) : Promise.resolve([]), prizesOf(g.id)]);
  const winner = winners[0];
  const n = totalWinners(prizes);
  const url = `${SITE}/giveaways/${g.slug}`;
  const img = bannerUrl(g);
  return (
    <div className="gw-wrap">
      <a href="/giveaways" className="gw-crumb">← All giveaways</a>
      <div className="gw-detail">
        <div>
          <div className="img">{img ? <img src={img} alt={g.prize_name} /> : <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 96 }} aria-hidden="true">🎁</div>}<Badge g={g} /></div>
          {g.prize_description && <div className="gw-box"><h2>About this giveaway</h2><p className="gw-text">{g.prize_description}</p></div>}
          <div className="gw-box" id="rules"><h2>Giveaway rules</h2><p className="gw-text">{g.rules || 'Rules will be published soon.'}</p>
            <p className="gw-text" style={{ marginTop: 12, color: '#9AA3AE', fontSize: 14 }}>One entry per email address and per Telegram username. Each valid entry receives one ticket and has an equal chance of winning. Winners are selected at random by our server; each person can win at most one prize. Winners must claim their prize within {g.claim_days} days.</p></div>
          <div className="gw-box" id="privacy"><h2>Privacy notice</h2><p className="gw-text">{g.privacy_notice || 'We use your name, email and Telegram username only to run this giveaway and to contact the winner. Your email is never shown publicly. Winners are announced with their first name, a partly hidden Telegram username and the ticket number.'}</p></div>
        </div>
        <aside className="gw-panel" style={{ position: 'sticky', top: 100 }}>
          <h1>{g.title}</h1>
          <div><div className="mono" style={{ fontSize: 11, letterSpacing: 1.5, color: '#6F7883', marginBottom: 8 }}>{n > 1 ? `${n} WINNERS · PRIZES` : 'PRIZE'}</div><PrizeList prizes={prizes} currency={g.currency} />{g.prize_value_cents > 0 && prizes.length > 1 && <div className="gw-value" style={{ marginTop: 8 }}>Total value {money(g.prize_value_cents, g.currency)}</div>}</div>
          <div className="gw-meta"><LiveCount slug={g.slug} initial={winner?.eligible ?? count} label={winner ? 'eligible participants' : 'participants'} /><CopyLink url={url} /></div>
          {winner ? (<div style={{ display: 'grid', gap: 8 }}>
            <div className="mono" style={{ fontSize: 11, letterSpacing: 1.5, color: '#E9B949' }}>CONGRATULATIONS TO {winners.length > 1 ? 'THE WINNERS' : 'THE WINNER'} · drawn {dt(winner.drawnAt)}</div>
            <WinnerList winners={winners} />
          </div>) : (<>
            {g.show_countdown && g.ends_at && ph === 'OPEN' && <Countdown to={g.ends_at} label="REGISTRATION CLOSES IN" />}
            {g.show_countdown && g.starts_at && ph === 'UPCOMING' && <Countdown to={g.starts_at} label="REGISTRATION OPENS IN" />}
            <JoinGiveaway slug={g.slug} title={g.title} prize={prizesLabel(prizes)} rulesAnchor={`/giveaways/${g.slug}#rules`} disabledText={joinBlock(g)} />
            {ph === 'CLOSED' && <p style={{ margin: 0, color: '#9AA3AE', fontSize: 14 }}>Registrations are closed. The winner will be drawn soon and announced here.</p>}
            {g.ends_at && ph === 'OPEN' && <p className="mono" style={{ margin: 0, color: '#6F7883', fontSize: 12 }}>Closes {dt(g.ends_at)}</p>}
          </>)}
        </aside>
      </div>
    </div>
  );
}
