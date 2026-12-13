import type { Metadata } from 'next';
import { getCustomer } from '@/lib/customer-session';
import { logout } from '../account/actions';

export const metadata: Metadata = { title: 'The 1% Partners — 1% Albania', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AffLayout({ children }: { children: React.ReactNode }) {
  const me = await getCustomer();
  return (
    <div className="acc">
      <header className="acc-top">
        <a href="/" className="acc-brand"><span className="logo">1%</span><span>The 1% Partners</span></a>
        <nav className="acc-nav" aria-label="Partner">
          <a href="/affiliate" className="hide-sm">Program</a>
          {me ? (<><a href="/affiliate/dashboard">Dashboard</a><a href="/account" className="hide-sm">Account</a><form action={logout}><button type="submit">Sign out</button></form></>)
            : <a href="/account/login?next=/affiliate/dashboard">Sign in</a>}
        </nav>
      </header>
      {children}
    </div>
  );
}
