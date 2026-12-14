import './giveaways.css';
import type { Metadata } from 'next';
import Script from 'next/script';

export const metadata: Metadata = {
  metadataBase: new URL('https://www.oneggbot.com'),
  title: 'Giveaways — 1% Albania',
  description: 'Join our free giveaways for a chance to win GG BOT trading robots and more. One ticket per person, equal chances, winners drawn live.',
  robots: { index: true, follow: true },
  icons: { icon: '/favicon.svg' },
};

export default function GiveawaysLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="gw" lang="en">
      <header className="gw-head">
        <div>
          <a href="/" className="gw-logo" aria-label="1% Albania, home">
            <img src="/img/logo-mark-blue.svg" alt="1%" width={56} height={35} style={{ display: 'block', height: 35, width: 'auto' }} />
            <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1 }}><img src="/img/logo-word-navy.svg" alt="ONEPERCENT" width={118} height={13} style={{ display: 'block', height: 13, width: 'auto' }} /><span className="mono" style={{ fontSize: 8.5, color: '#566684', letterSpacing: 2.4, marginTop: 4 }}>ALBANIA · TRADING ROBOTS</span></span>
          </a>
          <nav>
            <a href="/#koleksioni">Robots</a>
            <a href="/rezultatet">Results</a>
            <a className="btn gw-btn sm" href="/#koleksioni" style={{ marginLeft: 6 }}>Buy a robot</a>
          </nav>
        </div>
      </header>
      <main>{children}</main>
      <footer className="gw-foot">
        <div className="gw-wrap in">
          <nav><a href="/">Home</a><a href="/robot">Robots</a><a href="/rezultatet">Results</a><a href="/terms-of-service">Terms of Service</a></nav>
          <p className="mono" style={{ margin: 0, fontSize: 12, color: '#7887A0' }}>© 2026 1% ALBANIA</p>
        </div>
      </footer>
      <Script src="/js/header.js" strategy="afterInteractive" />
    </div>
  );
}
