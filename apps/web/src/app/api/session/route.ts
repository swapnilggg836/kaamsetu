import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001/api/v1';
const COOKIE_NAME = 'kaamsetu_token';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { accessToken?: string };
    const token = typeof body.accessToken === 'string' ? body.accessToken.trim() : '';
    if (!token) {
      return NextResponse.json({ error: 'Missing token' }, { status: 400 });
    }

    const meRes = await fetch(`${API_BASE_URL}/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });

    if (!meRes.ok) {
      return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
    }

    const me = await meRes.json();
    const res = NextResponse.json({ ok: true, user: me });
    res.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24,
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'Session verification failed' }, { status: 500 });
  }
}

export async function DELETE() {
  const cookieStore = await cookies();
  const hasCookie = cookieStore.has(COOKIE_NAME);
  const res = NextResponse.json({ ok: true, cleared: hasCookie });
  res.cookies.set(COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
