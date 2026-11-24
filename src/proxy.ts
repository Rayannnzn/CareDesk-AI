import { type NextRequest, NextResponse } from "next/server";

import { getSessionCookie } from "better-auth/cookies";

/**
 * Optimistic redirect only. It checks that a session cookie exists, not that it is valid.
 * Every page and server action still verifies the session on the server (src/server/session.ts).
 *
 * It does not redirect logged-in users away from the login page: a stale cookie would
 * then bounce between the two pages forever. The login page does that check itself.
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/auth/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
