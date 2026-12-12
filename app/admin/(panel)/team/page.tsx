import { requireOwner } from '@/lib/auth';
import { q } from '@/lib/db';
import { dt } from '@/lib/format';
import { addUser, resetPassword, toggleUser } from '../actions';

const MSG: Record<string, string> = { exists: 'Ky email ekziston.', self: 'Nuk mund ta çaktivizosh llogarinë tënde.', short: 'Fjalëkalimi duhet të ketë të paktën 10 karaktere.' };

export default async function Team(props: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const searchParams = await props.searchParams;
  const s = await requireOwner();
  const users = await q<{ id: number; name: string; email: string; role: string; active: boolean; created_at: string; open: number; done: number }>(
    `SELECT u.*, (SELECT count(*)::int FROM orders o WHERE o.assigned_to = u.id AND o.install_status <> 'DONE' AND o.payment_status = 'PAID') AS open,
            (SELECT count(*)::int FROM orders o WHERE o.assigned_to = u.id AND o.install_status = 'DONE') AS done
     FROM users u ORDER BY u.role, u.name`);
  return (
    <>
      <div className="top"><div><h1>Ekipi</h1><p className="sub">Owner sheh gjithçka. Support sheh dhe menaxhon vetëm porositë.</p></div></div>
      {searchParams.ok && <div className="ok">{searchParams.ok === 'pw' ? 'Fjalëkalimi u ndryshua.' : 'U shtua.'}</div>}
      {searchParams.err && <div className="alert">{MSG[searchParams.err] || 'Gabim.'}</div>}
      <div className="tblwrap" style={{ marginBottom: 18 }}>
        <table className="tbl">
          <thead><tr><th>Emri</th><th>Roli</th><th>Instalime të hapura</th><th>Të kryera</th><th>Statusi</th><th>Fjalëkalim i ri</th><th></th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}<div className="small">{u.email} · që më {dt(u.created_at)}</div></td>
                <td><span className={'b ' + (u.role === 'OWNER' ? 'b-red' : 'b-blue')}>{u.role}</span></td>
                <td className="mono">{u.open}</td><td className="mono">{u.done}</td>
                <td>{u.active ? <span className="b b-green">AKTIV</span> : <span className="b b-gray">JOAKTIV</span>}</td>
                <td><form action={resetPassword} className="row"><input type="hidden" name="id" value={u.id} /><input name="password" type="password" placeholder="min. 10 karaktere" aria-label={`Fjalëkalim i ri për ${u.name}`} style={{ width: 170 }} /><button className="btn btn-sm">Ndrysho</button></form></td>
                <td>{u.id !== s.uid && <form action={toggleUser}><input type="hidden" name="id" value={u.id} /><button className="btn btn-sm">{u.active ? 'Çaktivizo' : 'Aktivizo'}</button></form>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form action={addUser} className="card" style={{ maxWidth: 860 }}>
        <h2 style={{ fontSize: 17, marginBottom: 14 }}>Shto anëtar</h2>
        <div className="form">
          <div><label htmlFor="name">Emri</label><input id="name" name="name" required /></div>
          <div><label htmlFor="email">Email</label><input id="email" name="email" type="email" required /></div>
          <div><label htmlFor="password">Fjalëkalimi</label><input id="password" name="password" type="password" minLength={10} required /></div>
          <div><label htmlFor="role">Roli</label><select id="role" name="role" defaultValue="SUPPORT"><option value="SUPPORT">Support</option><option value="OWNER">Owner</option></select></div>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}><button className="btn btn-red">Shto</button></div>
      </form>
    </>
  );
}
