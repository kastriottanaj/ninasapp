import { NextResponse, type NextRequest } from 'next/server';

// Server-side gate for every staff page: no desk HTML is rendered unless Django confirms that the
// request carries a live session of the Nina's administrator. The API enforces the same rule on
// every endpoint, so this is defence in depth, not the only check.
const API_ORIGIN = process.env.NINAS_API_ORIGIN ?? 'http://127.0.0.1:8000';
const SESSION_COOKIE = 'ninas_desk_session';

async function isDeskAdmin(request: NextRequest): Promise<boolean> {
  if (!request.cookies.has(SESSION_COOKIE)) return false;
  try {
    const response = await fetch(`${API_ORIGIN}/api/v1/staff/session`, {
      headers: { cookie: request.headers.get('cookie') ?? '', accept: 'application/json' },
      cache: 'no-store',
    });
    return response.ok;
  } catch {
    return false; // fail closed when the API is unreachable
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const signedIn = await isDeskAdmin(request);

  if (pathname === '/login') {
    if (signedIn) return NextResponse.redirect(new URL('/orders', request.url));
    const response = NextResponse.next();
    response.headers.set('Cache-Control', 'no-store');
    return response;
  }
  if (!signedIn) {
    const login = new URL('/login', request.url);
    if (pathname !== '/') login.searchParams.set('next', pathname + search);
    return NextResponse.redirect(login);
  }
  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'no-store, private');
  return response;
}

export const config = {
  // Everything except the API (protected by Django itself) and static build assets.
  matcher: ['/((?!api/|_next/static|_next/image|favicon.ico).*)'],
};
