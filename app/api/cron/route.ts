// Thirret çdo ditë nga Vercel Cron (shih vercel.json): pastrim + kontroll i pagesave TRC20.
import { NextResponse } from 'next/server';
import { runCleanup } from '@/lib/cleanup';
import { checkTrc20 } from '@/lib/trc20';
import { processMissed, recalcRanks, reconcile, releaseDue } from '@/lib/aff/engine';
import { whopReconcile } from '@/lib/aff/whop-recon';
import { getSettings, setSetting } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ ok: false }, { status: 401 });
  const trc20 = await checkTrc20({ force: !!secret }).catch((e) => ({ error: (e as Error).message }));
  const cleanup = await runCleanup({ force: !!secret }).catch((e) => ({ error: (e as Error).message }));
  // programi i partnerëve: lirimet, rangjet (një herë në muaj), rakordimi financiar dhe me Whop
  // punët janë idempotente; pa CRON_SECRET kufizohen në një herë në orë
  const st = await getSettings();
  const due = !!secret || Date.now() - Number(st.aff_jobs_at || 0) > 60 * 60_000;
  if (due) await setSetting('aff_jobs_at', String(Date.now()));
  const aff = due ? {
    missed: await processMissed().catch((e) => (e as Error).message),
    release: await releaseDue().catch((e) => (e as Error).message),
    ranks: await recalcRanks().catch((e) => (e as Error).message),
    ledger: await reconcile().then((r) => r.findings.length).catch((e) => (e as Error).message),
    whop: await whopReconcile().then((r) => r.findings.length).catch((e) => (e as Error).message),
  } : { skipped: 'throttled' };
  return NextResponse.json({ ok: true, trc20, cleanup, aff });
}
