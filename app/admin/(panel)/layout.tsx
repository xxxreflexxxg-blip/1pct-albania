import { requireUser } from '@/lib/auth';
import { logout } from '../login/actions';
import Nav from './nav';
import { InstallButton } from '../pwa';
import { runCleanup } from '@/lib/cleanup';
import { checkTrc20 } from '@/lib/trc20';

export const dynamic = 'force-dynamic';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const s = await requireUser();
  // punë në sfond, maks. një herë në orë / 20 sekonda: pastrimi dhe kontrolli i pagesave TRC20
  await runCleanup().catch(() => {});
  await checkTrc20().catch(() => {});
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand"><span className="logo">1%</span><div><img src="/img/logo-word-navy.svg" alt="ONEPERCENT" width={110} height={12} style={{ display: 'block', height: 12, width: 'auto', marginBottom: 5 }} /><div className="small mono">PANELI</div></div></div>
        <Nav owner={s.role === 'OWNER'} />
        <InstallButton />
        <div className="who">
          <div style={{ fontWeight: 600 }}>{s.name}</div>
          <div className="small">{s.email}</div>
          <div className="row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
            <span className={'b ' + (s.role === 'OWNER' ? 'b-red' : 'b-blue')}>{s.role === 'OWNER' ? 'OWNER' : 'SUPPORT'}</span>
            <form action={logout}><button className="btn btn-sm">Dil</button></form>
          </div>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
