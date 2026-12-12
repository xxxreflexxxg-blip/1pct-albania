// Kontroll i shpejtë: a lidhet faqja me databazën? Nuk tregon kurrë fjalëkalimin.
import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { getSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function describeUrl() {
  const u = process.env.DATABASE_URL;
  if (!u) return { set: false, note: 'DATABASE_URL mungon te Vercel → Environment Variables' };
  try {
    const p = new URL(u);
    return { set: true, protocol: p.protocol, user: p.username, host: p.hostname, port: p.port, database: p.pathname.slice(1),
      passwordSet: !!p.password && !p.password.includes('YOUR'), passwordHasBrackets: /\[|\]|%5B|%5D/i.test(p.password) };
  } catch {
    return { set: true, note: 'DATABASE_URL nuk është link i vlefshëm (kontrollo hapësira ose shenja të veçanta në fjalëkalim)' };
  }
}

export async function GET(req: Request) {
  // Detajet shfaqen vetëm për stafin e kyçur ose me ?token=SETUP_TOKEN. Të tjerët shohin vetëm ok/jo.
  const token = new URL(req.url).searchParams.get('token');
  const allowed = (!!process.env.SETUP_TOKEN && token === process.env.SETUP_TOKEN) || !!(await getSession().catch(() => null));
  if (!allowed) {
    try { await q('SELECT 1'); return NextResponse.json({ ok: true }); } catch { return NextResponse.json({ ok: false }, { status: 500 }); }
  }
  const info = { url: describeUrl(), setupToken: !!process.env.SETUP_TOKEN, sessionSecret: (process.env.SESSION_SECRET || '').length >= 32 };
  try {
    const r = await q<{ now: string }>('SELECT now() AS now');
    const users = await q<{ n: number }>('SELECT count(*)::int AS n FROM users');
    return NextResponse.json({ ok: true, db: 'lidhja punon', time: r[0]?.now, users: users[0]?.n, ...info });
  } catch (e) {
    const msg = String((e as Error)?.message || e).replace(/postgres(ql)?:\/\/[^\s]+/g, '[link]');
    return NextResponse.json({ ok: false, error: msg, ...info }, { status: 500 });
  }
}
