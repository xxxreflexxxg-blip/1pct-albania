// Shfaq dokumentin e identitetit (i enkriptuar në databazë). Vetëm pronari; çdo shikim regjistrohet.
import { requireOwner } from '@/lib/auth';
import { one } from '@/lib/db';
import { openBuf } from '@/lib/crypto-box';
import { audit } from '@/lib/aff/engine';

export const dynamic = 'force-dynamic';
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await requireOwner();
  const { id } = await ctx.params;
  const d = await one<{ affiliate_id: number; data_enc: string; mime: string }>('SELECT affiliate_id, data_enc, mime FROM aff_kyc_docs WHERE id = $1', [Number(id)]);
  if (!d) return new Response('Not found', { status: 404 });
  await audit('KYC_DOCUMENT_VIEWED', { doc: Number(id) }, { affiliateId: d.affiliate_id, userId: s.uid });
  return new Response(new Uint8Array(openBuf(d.data_enc)), { headers: { 'Content-Type': d.mime, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'", 'Content-Disposition': 'inline' } });
}
