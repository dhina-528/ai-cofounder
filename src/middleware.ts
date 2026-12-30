import { NextRequest, NextResponse } from "next/server";

const PUBLIC_EXACT_ROUTES = new Set([
  "/",
  "/login",
  "/register",
  "/api/health",
  "/api/chat",
  "/dashboard",
  "/planner",
  "/agents",
  "/artifacts",
  "/knowledge",
  "/integrations",
  "/chat",
  "/onboarding",
  "/launch",
]);

const PUBLIC_PREFIX_ROUTES = [
  "/api/auth/",
  "/videos/",
  "/dashboard/",
  "/planner/",
  "/agents/",
  "/artifacts/",
  "/knowledge/",
  "/integrations/",
  "/chat/",
  "/onboarding/",
  "/launch/",
];

function isPublicOrDemoRoute(pathname: string): boolean {
  if (PUBLIC_EXACT_ROUTES.has(pathname)) {
    return true;
  }

  if (PUBLIC_PREFIX_ROUTES.some((prefix) => pathname.startsWith(prefix))) {
    return true;
  }

  // API routes enforce JSON 401/403 in their own route handlers rather than HTML redirects
  if (pathname.startsWith("/api/")) {
    return true;
  }

  return false;
}

function hasSessionCookie(request: NextRequest): boolean {
  return Boolean(
    request.cookies.get("authjs.session-token")?.value ||
      request.cookies.get("__Secure-authjs.session-token")?.value
  );
}

function applySecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return response;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicOrDemoRoute(pathname) || hasSessionCookie(request)) {
    return applySecurityHeaders(NextResponse.next());
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("callbackUrl", pathname);
  return applySecurityHeaders(NextResponse.redirect(loginUrl));
}

export const config = {
  matcher: [
    /*
     * Match all request paths except Next.js internals and static image/video assets.
     */
    "/((?!_next/static|_next/image|favicon.ico|images/|videos/).*)",
  ],
};
