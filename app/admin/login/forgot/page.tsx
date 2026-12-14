import Link from 'next/link';
import { requestStaffReset } from '../actions';

export default async function Forgot(props: { searchParams: Promise<{ sent?: string; err?: string }> }) {
  const sp = await props.searchParams;
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20, background: 'radial-gradient(700px circle at 80% 0%, #1E5EFF22, transparent 60%), #FFFFFF' }}>
      <form action={requestStaffReset} className="card" style={{ width: '100%', maxWidth: 400, padding: 32, display: 'grid', gap: 16 }}>
        <div className="row" style={{ gap: 12, marginBottom: 6 }}><span className="logo">1%</span><div><h1 style={{ fontSize: 20 }}>Harrove fjalëkalimin?</h1><div className="small mono">1% ALBANIA · PANELI</div></div></div>
        {sp.sent ? (<>
          <div className="ok" style={{ margin: 0 }} role="status">Nëse ky email është i një llogarie të panelit, të dërguam një link për rivendosje. Kontrollo inbox-in (edhe Spam). Linku vlen 30 minuta.</div>
          <Link href="/admin/login" className="btn" style={{ minHeight: 46 }}>← Kthehu te hyrja</Link>
        </>) : (<>
          {sp.err === 'noemail' && <div className="alert" role="alert">Dërgimi i email-it nuk është konfiguruar. Një owner tjetër mund ta ndryshojë fjalëkalimin te Paneli → Ekipi.</div>}
          <p className="small" style={{ margin: 0 }}>Shkruaj email-in me të cilin hyn në panel. Do të marrësh një link për të vendosur një fjalëkalim të ri.</p>
          <div><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" required /></div>
          <button className="btn btn-red" style={{ minHeight: 46 }}>Më dërgo linkun</button>
          <Link href="/admin/login" className="small" style={{ textAlign: 'center', padding: 8 }}>← Kthehu te hyrja</Link>
        </>)}
      </form>
    </div>
  );
}
