import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

// Revisión optimista: solo mira que exista la cookie de sesión. La revisión real
// (sesión vigente, cuenta activa, permisos) se hace en el layout del panel.
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const url = new URL('/entrar', request.url);
    url.searchParams.set('volver', request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ['/panel/:path*'] };
