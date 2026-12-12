import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { money } from '@/lib/format';
import { newOrder } from '../../actions';

export default async function NewOrder() {
  const me = await requireUser();
  const robots = await q<{ id: number; name: string; price_cents: number }>('SELECT id, name, price_cents FROM robots WHERE active ORDER BY sort_order');
  return (
    <>
      <div className="top"><div><Link href="/admin/orders" className="small">← Porositë</Link><h1 style={{ marginTop: 6 }}>Porosi me dorë</h1><p className="sub">P.sh. kur klienti paguan direkt ose të shkruan në Telegram.</p></div></div>
      <form action={newOrder} className="card" style={{ maxWidth: 820 }}>
        <div className="form">
          <div><label htmlFor="robot">Roboti</label><select id="robot" name="robot" required>{robots.map((r) => <option key={r.id} value={r.id}>{r.name} · {money(r.price_cents)}</option>)}</select></div>
          <div><label htmlFor="method">Pagesa</label><select id="method" name="method" defaultValue="WHOP"><option value="WHOP">Whop</option><option value="CRYPTO">Kripto</option><option value="MANUAL">Tjetër / cash</option><option value="FREE">Falas (FP Trading)</option></select></div>
          <div><label htmlFor="name">Emri i klientit</label><input id="name" name="name" required /></div>
          <div><label htmlFor="email">Email</label><input id="email" name="email" type="email" required /></div>
          <div><label htmlFor="telegram">Telegram</label><input id="telegram" name="telegram" placeholder="@përdoruesi" required /></div>
          <div><label htmlFor="mt5">MT5 ID (opsional)</label><input id="mt5" name="mt5" /></div>
        </div>
        <div style={{ marginTop: 14 }}><label htmlFor="note">Shënim (opsional)</label><textarea id="note" name="note" /></div>
        <div className="row" style={{ marginTop: 16, justifyContent: 'space-between' }}>
          {me.role === 'OWNER' && <label className="row" style={{ margin: 0, fontWeight: 500 }}><input type="checkbox" name="paid" style={{ width: 18, minHeight: 18 }} /> Pagesa është marrë tashmë</label>}
          <button className="btn btn-red">Krijo porosinë</button>
        </div>
      </form>
    </>
  );
}
