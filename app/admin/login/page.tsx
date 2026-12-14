import { login } from './actions';

export default async function Login(props: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const searchParams = await props.searchParams;
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20, background: 'radial-gradient(700px circle at 80% 0%, #1E5EFF22, transparent 60%), #FFFFFF' }}>
      <form action={login} className="card" style={{ width: '100%', maxWidth: 400, padding: 32, display: 'grid', gap: 16 }}>
        <div className="row" style={{ gap: 12, marginBottom: 6 }}>
          <span className="logo">1%</span>
          <div><h1 style={{ fontSize: 20 }}>Paneli</h1><div className="small mono">1% ALBANIA</div></div>
        </div>
        {searchParams.ok === 'reset' && <div className="ok" role="status" style={{ margin: 0 }}>Fjalëkalimi u ndryshua. Hyr me fjalëkalimin e ri.</div>}
        {searchParams.err === 'locked' && <div className="alert" role="alert">Shumë përpjekje të gabuara. Për siguri, hyrja u bllokua për 15 minuta.</div>}
        {searchParams.err && searchParams.err !== 'locked' && <div className="alert" role="alert">Email-i ose fjalëkalimi nuk është i saktë.</div>}
        <div><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" required /></div>
        <div><label htmlFor="password">Fjalëkalimi</label><input id="password" name="password" type="password" autoComplete="current-password" required /></div>
        <button className="btn btn-red" style={{ minHeight: 46 }}>Hyr</button>
        <a href="/admin/login/forgot" className="small" style={{ textAlign: 'center', padding: 8 }}>Harrove fjalëkalimin?</a>
      </form>
    </div>
  );
}
