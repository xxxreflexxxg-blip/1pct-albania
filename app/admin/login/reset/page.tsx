import Link from 'next/link';
import { createHash } from 'node:crypto';
import { one } from '@/lib/db';
import { resetStaffPassword } from '../actions';

export const dynamic = 'force-dynamic';

const ERR: Record<string, string> = { short: 'Fjalëkalimi duhet të ketë të paktën 10 karaktere.', match: 'Dy fjalëkalimet nuk përputhen.' };
export default async function Reset(props: { searchParams: Promise<{ token?: string; err?: string }> }) {
  const sp = await props.searchParams;
  // linku kontrollohet që në hapje: i skaduar / i përdorur / i rremë → njoftim menjëherë
  const valid = !!sp.token && /^[\w-]{30,80}$/.test(sp.token) && !!(await one(`SELECT 1 FROM staff_password_resets r JOIN users u ON u.id = r.user_id
     WHERE r.token_hash = $1 AND r.used_at IS NULL AND r.expires_at > now() AND u.active`, [createHash('sha256').update(sp.token).digest('hex')]));
  const bad = sp.err === 'invalid' || !valid;
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20, background: 'radial-gradient(700px circle at 80% 0%, #1E5EFF22, transparent 60%), #FFFFFF' }}>
      <form action={resetStaffPassword} className="card" style={{ width: '100%', maxWidth: 400, padding: 32, display: 'grid', gap: 16 }}>
        <div className="row" style={{ gap: 12, marginBottom: 6 }}><span className="logo">1%</span><div><h1 style={{ fontSize: 20 }}>Fjalëkalim i ri</h1><div className="small mono">1% ALBANIA · PANELI</div></div></div>
        {bad ? (<>
          <div className="alert" role="alert" style={{ margin: 0 }}>Linku nuk vlen më: ka skaduar (30 minuta), është përdorur, ose është kërkuar një link më i ri.</div>
          <Link href="/admin/login/forgot" className="btn btn-red" style={{ minHeight: 46 }}>Kërko një link të ri</Link>
        </>) : (<>
          {sp.err && ERR[sp.err] && <div className="alert" role="alert" style={{ margin: 0 }}>{ERR[sp.err]}</div>}
          <input type="hidden" name="token" value={sp.token} />
          <div><label htmlFor="password">Fjalëkalimi i ri (min. 10 karaktere)</label><input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required /></div>
          <div><label htmlFor="password2">Përsërite fjalëkalimin</label><input id="password2" name="password2" type="password" autoComplete="new-password" minLength={10} required /></div>
          <button className="btn btn-red" style={{ minHeight: 46 }}>Ruaj fjalëkalimin</button>
          <p className="small" style={{ margin: 0 }}>Pas ndryshimit dilet automatikisht nga të gjitha pajisjet. Hyr përsëri me fjalëkalimin e ri.</p>
        </>)}
      </form>
    </div>
  );
}
