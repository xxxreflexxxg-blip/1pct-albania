import type { Metadata } from 'next';
import { bannerUrl, money, phaseOf, publicGiveaways, type Giveaway } from '@/lib/giveaways';
import { Countdown, JoinGiveaway, LiveCount } from './ui';
import { Badge, joinBlock, PrizeChips, WinnerList } from './parts';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Giveaways — Win GG BOT trading robots | 1% Albania',
  alternates: { canonical: 'https://www.oneggbot.com/giveaways' },
  openGraph: { title: 'Giveaways — 1% Albania', description: 'Free to enter. One ticket per person, equal chances, winners drawn live.', url: 'https://www.oneggbot.com/giveaways', images: ['/og/home.jpg'], type: 'website' },
};
const dDate = (v: string) => new Date(v).toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai', day: 'numeric', month: 'short', year: 'numeric' });

function Img({ g }: { g: Giveaway }) {
  const u = bannerUrl(g);
  return <div className="img">{u ? <img src={u} alt={g.prize_name} loading="lazy" /> : <div className="ph" aria-hidden="true">🎁</div>}<Badge g={g} /></div>;
}

export default async function Giveaways() {
  const { active, previous, winners, prizes } = await publicGiveaways();
  return (
    <>
      <section className="gw-hero gw-wrap">
        <span className="gw-kicker">🎁 FREE TO ENTER · NO ACCOUNT NEEDED</span>
        <h1 className="disp">Win with the <em>1%</em></h1>
        <p>Enter our giveaways in seconds. One ticket per person, every participant has the same chance, and winners are drawn live at random.</p>
      </section>

      <section className="gw-sec gw-wrap" aria-labelledby="h-active">
        <h2 id="h-active">Active Giveaways <span className="n">{active.length}</span></h2>
        {active.length ? (
          <div className="gw-grid">
            {active.map((g, i) => {
              const ph = phaseOf(g);
              return (
                <article key={g.id} className={`gw-card${ph === 'OPEN' ? ' live' : ''}`} style={{ animationDelay: `${i * 90}ms` }}>
                  <a href={`/giveaways/${g.slug}`} className="stretch" aria-label={g.title} />
                  <Img g={g} />
                  <div className="body">
                    <h3>{g.title}</h3>
                    <PrizeChips prizes={prizes.get(g.id) || []} />
                    {g.prize_description && <p className="desc">{g.prize_description}</p>}
                    <div className="gw-meta">
                      <span className="gw-value">{g.prize_value_cents ? `Total value ${money(g.prize_value_cents, g.currency)}` : ''}</span>
                      <LiveCount slug={g.slug} initial={g.participants} />
                    </div>
                    <div className="foot">
                      {g.show_countdown && g.ends_at && ph === 'OPEN' && <Countdown to={g.ends_at} label="ENDS IN" />}
                      {g.show_countdown && g.starts_at && ph === 'UPCOMING' && <Countdown to={g.starts_at} label="STARTS IN" />}
                      <JoinGiveaway slug={g.slug} title={g.title} prize={g.prize_name} rulesAnchor={`/giveaways/${g.slug}#rules`} disabledText={joinBlock(g)} />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : <div className="gw-empty"><div style={{ fontSize: 40 }}>🎁</div><p style={{ margin: '8px 0 0' }}>No active giveaways right now. Follow us on Telegram so you don&apos;t miss the next one.</p></div>}
      </section>

      <section className="gw-sec gw-wrap" aria-labelledby="h-prev">
        <h2 id="h-prev">Previous Giveaways <span className="n">{previous.length}</span></h2>
        {previous.length ? (
          <div className="gw-grid">
            {previous.map((g, i) => {
              const ws = winners.get(g.id) || [];
              return (
                <article key={g.id} className="gw-card" style={{ animationDelay: `${i * 90}ms` }}>
                  <a href={`/giveaways/${g.slug}`} className="stretch" aria-label={g.title} />
                  <Img g={g} />
                  <div className="body">
                    <h3>{g.title}</h3>
                    <div className="gw-meta">
                      <span className="gw-count"><b>{(ws[0]?.eligible ?? g.participants).toLocaleString('en')}</b> participants</span>
                      {ws[0] && <span className="gw-count">drawn {dDate(ws[0].drawnAt)}</span>}
                    </div>
                    {ws.length ? <WinnerList winners={ws.slice(0, 5)} /> : <div className="gw-win"><span className="s">Completed</span></div>}
                    {ws.length > 5 && <a href={`/giveaways/${g.slug}`} className="gw-count" style={{ position: 'relative', zIndex: 2 }}>+ {ws.length - 5} more winners →</a>}
                  </div>
                </article>
              );
            })}
          </div>
        ) : <div className="gw-empty">Completed giveaways and their winners will appear here.</div>}
      </section>
    </>
  );
}
