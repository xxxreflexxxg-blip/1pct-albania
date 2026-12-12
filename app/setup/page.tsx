import { redirect } from 'next/navigation';
import { one } from '@/lib/db';
import { setupOwner } from './actions';

export const dynamic = 'force-dynamic';

// Faqe që përdoret VETËM një herë: krijon llogarinë e owner-it dhe robotët në databazën online.
export default async function Setup(props: { searchParams: Promise<{ token?: string; err?: string }> }) {
  const searchParams = await props.searchParams;
  const n = await one<{ n: number }>('SELECT count(*)::int AS n FROM users');
  if (n && n.n > 0) redirect('/admin/login');
  const ok = !!process.env.SETUP_TOKEN && searchParams.token === process.env.SETUP_TOKEN;
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20 }}>
      <form action={setupOwner} className="card" style={{ width: '100%', maxWidth: 440, padding: 32, display: 'grid', gap: 16 }}>
        <div className="row" style={{ gap: 12 }}><span className="logo">1%</span><div><h1 style={{ fontSize: 20 }}>Konfigurimi i parë</h1><div className="small">Krijo llogarinë tënde si owner.</div></div></div>
        {!ok ? (
          <div className="alert">Hap këtë faqe me linkun që përmban kodin e konfigurimit: <span className="mono">/setup?token=KODI_YT</span> (KODI_YT = vlera e SETUP_TOKEN te Vercel).</div>
        ) : (
          <>
            {searchParams.err === 'form' && <div className="alert">Kontrollo të dhënat. Fjalëkalimi duhet të ketë të paktën 10 karaktere.</div>}
            <input type="hidden" name="token" value={searchParams.token} />
            <div><label htmlFor="name">Emri</label><input id="name" name="name" required /></div>
            <div><label htmlFor="email">Email</label><input id="email" name="email" type="email" required /></div>
            <div><label htmlFor="password">Fjalëkalimi (min. 10 karaktere)</label><input id="password" name="password" type="password" minLength={10} required /></div>
            <button className="btn btn-red" style={{ minHeight: 46 }}>Krijo llogarinë dhe hyr</button>
          </>
        )}
      </form>
    </div>
  );
}
