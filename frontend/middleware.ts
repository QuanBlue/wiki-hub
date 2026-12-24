/**
 * Route guard: everything requires a session except the login page itself.
 *
 * This is a *cheap* check — it only asks whether a session cookie is present,
 * never whether it is valid. Verifying the token here would mean an API round
 * trip on every navigation, and it would duplicate authority that belongs to
 * the backend. A forged or expired cookie gets past this middleware and is then
 * rejected by the API, which is the layer that actually decides.
 *
 * The guard exists for UX (send signed-out visitors to the login form), not for
 * security. Never put an authorization decision here.
 *
 * It also gives each page its Content-Security-Policy, which needs a fresh nonce
 * per response and so cannot live with the static headers in next.config.ts.
 */

import { NextResponse, type NextRequest } from "next/server";

import { buildContentSecurityPolicy } from "@/lib/csp";

const ACCESS_COOKIE_NAME = "wikihub_access";

/**
 * Routes reachable without a session.
 *
 * "/share" is the external read-only document viewer reachable with a
 * public share token, with optional password protection.
 */
const PUBLIC_PATHS = ["/login", "/print", "/contact-admin", "/share", "/privacy"];

/** API requests must reach the backend, including unauthenticated login calls. */
export function isApiRequestPath(pathname: string): boolean {
  return pathname.startsWith("/api/");
}

/** Assets and Next runtime endpoints must never be turned into a login page. */
export function bypassesSessionGuard(pathname: string): boolean {
  return (
    isApiRequestPath(pathname) ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    /\.(?:js|mjs|css|map|json|svg|png|jpe?g|gif|webp|ico|woff2?|ttf|eot)$/i.test(
      pathname,
    )
  );
}

/** Continue to the page, with the policy on the response and its nonce on the request. */
function pageWithCsp(request: NextRequest): NextResponse {
  const nonce = btoa(crypto.randomUUID());
  const policy = buildContentSecurityPolicy({
    nonce,
    officeUrl: process.env.NEXT_PUBLIC_ONLYOFFICE_DOCUMENT_SERVER_URL,
    isDev: process.env.NODE_ENV === "development",
  });
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  // Next.js reads the nonce from here and puts it on the scripts it emits.
  headers.set("content-security-policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // API requests are proxied to the backend by next.config.ts. They must never
  // be redirected to /login here: the login request itself has no cookie yet,
  // and the backend is the authority that returns its 401/Set-Cookie response.
  if (bypassesSessionGuard(pathname)) {
    return NextResponse.next();
  }

  const hasSession = Boolean(request.cookies.get(ACCESS_COOKIE_NAME)?.value);
  const isPublic = PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

  if (!hasSession && !isPublic) {
    const loginUrl = new URL("/login", request.url);
    // Preserve where the user was heading so login can return them there.
    const target = `${pathname}${search}`;
    if (target && target !== "/") {
      loginUrl.searchParams.set("next", target);
    }
    return NextResponse.redirect(loginUrl);
  }

  return pageWithCsp(request);
}

export const config = {
  /**
   * Skip Next.js internals, the favicon and static assets. Without this the
   * middleware would run for every chunk request and redirect them to /login,
   * breaking the login page's own JavaScript.
   */
  matcher: [
    "/((?!api/|_next/|favicon.ico|.*\\.(?:js|mjs|css|map|json|svg|png|jpe?g|gif|webp|ico|woff2?|ttf|eot)$).*)",
  ],
};
