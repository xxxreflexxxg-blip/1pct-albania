import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, readSession } from './lib/session';

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith('/admin') && !pathname.startsWith('/admin/login')) {
    const s = await readSession(req.cookies.get(COOKIE)?.value);
    if (!s) return NextResponse.redirect(new URL('/admin/login', req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ['/admin/:path*'] };
