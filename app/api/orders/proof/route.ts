// Klienti ngarkon foton (screenshot) e pagesës. Porosia mbetet "Në pritje" derisa ta konfirmojë stafi.
import { NextResponse } from 'next/server';
import { one, q } from '@/lib/db';
import { logEvent } from '@/lib/orders';
import { corsHeaders } from '@/lib/cors';
import { sendProof } from '@/lib/telegram';

export const dynamic = 'force-dynamic';
const MAX = 4 * 1024 * 1024; // 4 MB (faqja e kompreson foton para dërgimit)
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

function sniffImage(b: Uint8Array): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'image/webp';
  if (b.length > 12 && String.fromCharCode(...b.slice(4, 8)) === 'ftyp' && /heic|heix|mif1|msf1|hevc/.test(String.fromCharCode(...b.slice(8, 12)))) return 'image/heic';
  return null;
}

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
  const o = await one<{ id: number; payment_status: string; old: boolean }>(
    `SELECT id, payment_status, created_at < now() - interval '7 days' AS old FROM orders WHERE telegram_token = $1`, [key]);
  if (!o) return NextResponse.json({ error: 'Porosia nuk u gjet' }, { status: 404, headers: h });
  if (o.payment_status === 'PAID' || o.old) return NextResponse.json({ error: 'Kjo porosi nuk pranon më foto. Na shkruaj në Telegram.' }, { status: 400, headers: h });
  const count = await one<{ n: number }>('SELECT count(*)::int AS n FROM payment_proofs WHERE order_id = $1', [o.id]);
  if ((count?.n ?? 0) >= 5) return NextResponse.json({ error: 'Ke dërguar tashmë disa foto. Na shkruaj në Telegram.' }, { status: 429, headers: h });
  const buf = new Uint8Array(await file.arrayBuffer());
  // kontrollo përmbajtjen e vërtetë të skedarit (jo vetëm llojin që deklaron shfletuesi)
  const real = sniffImage(buf);
  if (!real) return NextResponse.json({ error: 'Dërgo një foto (JPG, PNG ose WEBP).' }, { status: 400, headers: h });
  const p = await one<{ id: number }>('INSERT INTO payment_proofs (order_id, mime, size_bytes, data) VALUES ($1,$2,$3,$4) RETURNING id', [o.id, real, buf.byteLength, buf]);
  await logEvent(o.id, 'PROOF_UPLOADED', null, null);
  // fotoja shkon menjëherë te tema e porosisë në grupin e supportit
  if (p) await sendProof(p.id).catch((e) => console.error('[telegram]', e.message));
  return NextResponse.json({ ok: true }, { headers: h });
}
