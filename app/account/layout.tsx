import type { Metadata } from 'next';
import { getCustomer } from '@/lib/customer-session';
import { logout } from './actions';

export const metadata: Metadata = { title: 'My account — 1% Albania', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const me = await getCustomer();
  return (
    <div className="acc" lang="en">
      <header className="acc-top">
        <a href="/" className="acc-brand"><span className="logo">1%</span><span>1% Albania</span></a>
        <nav className="acc-nav" aria-label="Account">
          <a href="/" className="hide-sm">Home</a>
          <a href="/robot" className="hide-sm">Robots</a>
          {me ? (<>
            <a href="/account">Dashboard</a>
            <a href="/account#transactions">Transactions</a>
            <form action={logout}><button type="submit">Sign out</button></form>
          </>) : <a href="/account/login">Sign in</a>}
        </nav>
      </header>
      {children}
    </div>
  );
}
