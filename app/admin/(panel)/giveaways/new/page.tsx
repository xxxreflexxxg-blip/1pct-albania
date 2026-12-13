import Link from 'next/link';
import { requireOwner } from '@/lib/auth';
import { GiveawayForm } from '../form';

export default async function NewGiveaway(props: { searchParams: Promise<{ err?: string }> }) {
  await requireOwner();
  const sp = await props.searchParams;
  return (<>
    <div className="top"><div><Link href="/admin/giveaways" className="small gw-back">← Giveaways</Link><h1>Giveaway i ri</h1><p className="sub">Plotëso titullin dhe çmimin. Gjithçka tjetër është opsionale.</p></div></div>
    <div className="card"><GiveawayForm err={sp.err} /></div>
  </>);
}
