// Fotoja (banner) e giveaway-t. Për giveaway-t e papublikuar shihet vetëm nga stafi.
import { one } from '@/lib/db';
import { getSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response('Not found', { status: 404 });
  const r = await one<{ banner: Buffer | Uint8Array | null; banner_mime: string | null; published: boolean; status: string }>('SELECT banner, banner_mime, published, status FROM giveaways WHERE id = $1', [id]);
  if (!r?.banner || !r.banner_mime) return new Response('Not found', { status: 404 });
  const pub = r.published && r.status !== 'DRAFT';
  if (!pub && !(await getSession())) return new Response('Not found', { status: 404 });
  return new Response(Buffer.from(r.banner), { headers: { 'Content-Type': r.banner_mime, 'Cache-Control': pub ? 'public, max-age=86400, immutable' : 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" } });
}
