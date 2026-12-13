'use client';
import type React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const I = {
  home: <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13h6V4H4zm10 7h6v-9h-6zM4 20h6v-4H4zm10-11h6V4h-6z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>,
  orders: <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" /></svg>,
  robots: <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="7" width="14" height="11" rx="4" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M12 7V4M9.5 12h.01M14.5 12h.01" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>,
  results: <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19h16M6 15l4-4 3 3 5-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  settings: <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>,
  terms: <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l4 4v14H7zM14 3v4h4M9.5 13l2 2 3.5-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" /></svg>,
  gift: <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.5-3-5-3.5-5-1.2C7 7 9.5 7 12 7zm0 0c1.5-3 5-3.5 5-1.2C17 7 14.5 7 12 7z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /></svg>,
  team: <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 010 7M21 20c0-2.6-1.6-4.8-4-5.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>,
};

export default function Nav({ owner }: { owner: boolean }) {
  const p = usePathname();
  const items: [string, string, React.JSX.Element, boolean][] = [
    ['/admin', 'Përmbledhje', I.home, true],
    ['/admin/orders', 'Porositë', I.orders, true],
    ['/admin/terms', 'Terms Acceptance', I.terms, true],
    ['/admin/customers', 'Klientët', I.team, true],
    ['/admin/affiliates', 'Partnerët', I.results, owner],
    ['/admin/giveaways', 'Giveaways', I.gift, owner],
    ['/admin/robots', 'Robotët', I.robots, owner],
    ['/admin/results', 'Rezultatet', I.results, owner],
    ['/admin/team', 'Ekipi', I.team, owner],
    ['/admin/settings', 'Cilësimet', I.settings, owner],
  ];
  return (
    <nav className="nav" aria-label="Paneli">
      {items.filter((i) => i[3]).map(([href, label, icon]) => {
        const on = href === '/admin' ? p === '/admin' : p.startsWith(href);
        return <Link key={href} href={href} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}>{icon}{label}</Link>;
      })}
    </nav>
  );
}
