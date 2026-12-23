import { ADMIN_ROLES, UserRole } from '@kaamsetu/shared';
import { NextRequest, NextResponse } from 'next/server';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001/api/v1';
const COOKIE_NAME = 'kaamsetu_token';

interface ServerMePayload {
  id: string;
  role: UserRole;
  mfaVerified?: boolean;
}

const WORKER_ROUTES = ['/worker', '/applications', '/saved-jobs'];
const OWNER_ROUTES = ['/owner'];
const SHARED_AUTH_ROUTES = ['/notifications', '/reports'];

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
    return NextResponse.redirect(new URL('/worker', req.url));
  }

  const isAdminLogin = pathname === '/admin/login';
  const isAdminRoute = pathname === '/admin' || (pathname.startsWith('/admin/') && !isAdminLogin);
  const isWorkerRoute = matchesPrefix(pathname, WORKER_ROUTES);
  const isOwnerRoute = matchesPrefix(pathname, OWNER_ROUTES);
  const isSharedAuthRoute = matchesPrefix(pathname, SHARED_AUTH_ROUTES);

  if (!isAdminRoute && !isAdminLogin && !isWorkerRoute && !isOwnerRoute && !isSharedAuthRoute) {
    return NextResponse.next();
  }

  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token) {
    if (isAdminLogin) {
      return NextResponse.next();
    }
    return NextResponse.redirect(new URL(isAdminRoute ? '/admin/login' : '/login', req.url));
  }

  let me: ServerMePayload | null = null;
  try {
    const res = await fetch(`${API_BASE_URL}/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (res.ok) {
      me = (await res.json()) as ServerMePayload;
    }
  } catch {
    me = null;
  }

  if (!me) {
    if (isAdminLogin) {
      return NextResponse.next();
    }
    const redirectRes = NextResponse.redirect(
      new URL(isAdminRoute ? '/admin/login' : '/login', req.url),
    );
    redirectRes.cookies.set(COOKIE_NAME, '', { path: '/', maxAge: 0 });
    return redirectRes;
  }

  const isAdminRole = (ADMIN_ROLES as readonly string[]).includes(me.role);
  const isOwnerRole = me.role === UserRole.BUSINESS_OWNER;
  const isWorkerRole = me.role === UserRole.WORKER;

  if (isAdminLogin) {
    if (isAdminRole && me.mfaVerified) {
      return NextResponse.redirect(new URL('/admin', req.url));
    }
    return NextResponse.next();
  }

  if (isAdminRoute) {
    if (!isAdminRole) {
      return NextResponse.rewrite(new URL('/forbidden', req.url), { status: 403 });
    }
    if (!me.mfaVerified) {
      return NextResponse.redirect(new URL('/admin/login', req.url));
    }
    return NextResponse.next();
  }

  if (isOwnerRoute && !isOwnerRole) {
    return NextResponse.rewrite(new URL('/forbidden', req.url), { status: 403 });
  }

  if (isWorkerRoute && !isWorkerRole) {
    return NextResponse.rewrite(new URL('/forbidden', req.url), { status: 403 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard',
    '/dashboard/:path*',
    '/worker',
    '/worker/:path*',
    '/applications',
    '/applications/:path*',
    '/saved-jobs',
    '/saved-jobs/:path*',
    '/notifications',
    '/notifications/:path*',
    '/reports',
    '/reports/:path*',
    '/owner',
    '/owner/:path*',
    '/admin',
    '/admin/:path*',
  ],
};
