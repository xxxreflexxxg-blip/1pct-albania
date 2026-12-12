// Shfaq foton e pagesës, vetëm për përdoruesit e kyçur në panel.
import { getSession } from '@/lib/auth';
import { one } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const s = await getSession();
  if (!s) return new Response('Jo i autorizuar', { status: 401 });
  const p = await one<{ mime: string; data: Uint8Array | Buffer }>('SELECT mime, data FROM payment_proofs WHERE id = $1', [Number(params.id)]);
  if (!p) return new Response('Nuk u gjet', { status: 404 });
  return new Response(p.data as unknown as BodyInit, { headers: { 'Content-Type': p.mime, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src 'self'; sandbox", 'Content-Disposition': 'inline' } });
}
