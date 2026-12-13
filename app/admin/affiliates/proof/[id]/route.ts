import { requireOwner } from '@/lib/auth';
import { one } from '@/lib/db';

export const dynamic = 'force-dynamic';
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  await requireOwner();
  const { id } = await ctx.params;
  const w = await one<{ proof: Buffer | Uint8Array | null; proof_mime: string | null }>('SELECT proof, proof_mime FROM aff_withdrawals WHERE id = $1', [Number(id)]);
  if (!w?.proof || !w.proof_mime) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(w.proof), { headers: { 'Content-Type': w.proof_mime, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src 'self'" } });
}
