// Shfaq foton e pagesës, vetëm për përdoruesit e kyçur në panel.
import { getSession } from '@/lib/auth';
import { one } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const s = await getSession();
  if (!s) return new Response('Jo i autorizuar', { status: 401 });
  const p = await one<{ mime: string; data: Uint8Array | Buffer }>('SELECT mime, data FROM payment_proofs WHERE id = $1', [Number(params.id)]);
  if (!p) return new Response('Nuk u gjet', { status: 404 });
  return new Response(p.data as unknown as BodyInit, { headers: { 'Content-Type': p.mime, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
}
