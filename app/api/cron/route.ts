// Thirret çdo ditë nga Vercel Cron (shih vercel.json): pastrim + kontroll i pagesave TRC20.
import { NextResponse } from 'next/server';
import { runCleanup } from '@/lib/cleanup';
import { checkTrc20 } from '@/lib/trc20';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ ok: false }, { status: 401 });
  const trc20 = await checkTrc20({ force: !!secret }).catch((e) => ({ error: (e as Error).message }));
  const cleanup = await runCleanup({ force: !!secret }).catch((e) => ({ error: (e as Error).message }));
  return NextResponse.json({ ok: true, trc20, cleanup });
}
