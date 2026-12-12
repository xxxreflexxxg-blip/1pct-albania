// Whop thërret këtë adresë kur një pagesë kalon. Porosia shënohet "Paguar" vetë.
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { firstTime, handleWhopFailed, handleWhopPayment, verifyWhop } from '@/lib/whop';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWhop(raw, req.headers)) return NextResponse.json({ ok: false }, { status: 401 });
  let ev: { id?: string; type?: string; data?: any };
  try { ev = JSON.parse(raw); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const id = req.headers.get('webhook-id') || ev.id || '';
  if (ev.type !== 'payment.succeeded' && ev.type !== 'payment.failed') return NextResponse.json({ ok: true, ignored: ev.type });
  if (!(await firstTime(id, 'whop', ev.type))) return NextResponse.json({ ok: true, duplicate: true });
  if (ev.type === 'payment.failed') { const f = await handleWhopFailed(ev.data || {}); return NextResponse.json(f); }
  const r = await handleWhopPayment(ev.data || {});
  revalidatePath('/admin', 'layout');
  return NextResponse.json(r);
}
