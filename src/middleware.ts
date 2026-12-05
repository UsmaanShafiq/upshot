import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/server/auth";

/**
 * Everything is behind the password except the shared report links, which are
 * the whole point of sharing — a client opens one without an account. They are
 * protected by an unguessable token and a per-report switch instead.
 */
// The cron route checks its own secret (CRON_SECRET) instead of the password.
const PUBLIC = [/^\/login$/, /^\/r\/[^/]+$/, /^\/api\/cron\/sync$/];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC.some((pattern) => pattern.test(pathname))) {
    return NextResponse.next();
  }

  // With no password configured the gate is open — a fresh clone runs without
  // setup. Production sets AUTH_PASSWORD.
  const password = process.env.AUTH_PASSWORD;
  if (!password) {
    // Open on a laptop so a fresh clone runs; never open on the internet.
    if (process.env.VERCEL) {
      return new NextResponse("AUTH_PASSWORD is not set. Add it in the Vercel project settings and redeploy.", {
        status: 503,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (await verifySession(token, password)) {
    return NextResponse.next();
  }

  const login = request.nextUrl.clone();
  login.pathname = "/login";
  login.searchParams.set("next", pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
