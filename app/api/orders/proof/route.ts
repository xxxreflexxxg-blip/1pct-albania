// Klienti ngarkon foton (screenshot) e pagesës. Porosia mbetet "Në pritje" derisa ta konfirmojë stafi.
import { NextResponse } from 'next/server';
import { one, q } from '@/lib/db';
import { logEvent } from '@/lib/orders';
import { corsHeaders } from '@/lib/cors';
import { sendProof } from '@/lib/telegram';

export const dynamic = 'force-dynamic';
const MAX = 4 * 1024 * 1024; // 4 MB (faqja e kompreson foton para dërgimit)
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

export async function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req.headers.get('origin')) });
}

export async function POST(req: Request) {
  const h = corsHeaders(req.headers.get('origin'));
  let fd: FormData;
  try { fd = await req.formData(); } catch { return NextResponse.json({ error: 'Dërgimi dështoi. Provo përsëri.' }, { status: 400, headers: h }); }
  const key = String(fd.get('key') || '');
  const file = fd.get('file');
  if (!/^[0-9a-f]{24}$/.test(key) || !(file instanceof Blob)) return NextResponse.json({ error: 'Të dhëna të pavlefshme' }, { status: 400, headers: h });
  if (!TYPES.includes(file.type)) return NextResponse.json({ error: 'Dërgo një foto (JPG, PNG ose WEBP).' }, { status: 400, headers: h });
  if (file.size > MAX) return NextResponse.json({ error: 'Fotoja është shumë e madhe (maks. 4 MB).' }, { status: 400, headers: h });
  const o = await one<{ id: number; payment_status: string }>('SELECT id, payment_status FROM orders WHERE telegram_token = $1', [key]);
  if (!o) return NextResponse.json({ error: 'Porosia nuk u gjet' }, { status: 404, headers: h });
  const count = await one<{ n: number }>('SELECT count(*)::int AS n FROM payment_proofs WHERE order_id = $1', [o.id]);
  if ((count?.n ?? 0) >= 5) return NextResponse.json({ error: 'Ke dërguar tashmë disa foto. Na shkruaj në Telegram.' }, { status: 429, headers: h });
  const buf = new Uint8Array(await file.arrayBuffer());
  const p = await one<{ id: number }>('INSERT INTO payment_proofs (order_id, mime, size_bytes, data) VALUES ($1,$2,$3,$4) RETURNING id', [o.id, file.type, buf.byteLength, buf]);
  await logEvent(o.id, 'PROOF_UPLOADED', null, null);
  // fotoja shkon menjëherë te tema e porosisë në grupin e supportit
  if (p) await sendProof(p.id).catch((e) => console.error('[telegram]', e.message));
  return NextResponse.json({ ok: true }, { headers: h });
}
