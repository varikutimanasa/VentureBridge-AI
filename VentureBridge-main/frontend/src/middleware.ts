import { NextResponse, type NextRequest } from "next/server";

const ROLES = ["entrepreneur", "investor", "mentor"] as const;
const ANY_ROLE_PREFIXES = ["/notifications", "/settings", "/messages"];

export function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const hint = req.cookies.get("vb_session")?.value;
  const known = hint && (ROLES as readonly string[]).includes(hint) ? hint : null;

  if (pathname === "/login" || pathname === "/register") {
    if (known && searchParams.get("reason") !== "expired") {
      return NextResponse.redirect(new URL(`/${known}/dashboard`, req.url));
    }
    return NextResponse.next();
  }

  const roleSegment = ROLES.find((r) => pathname === `/${r}` || pathname.startsWith(`/${r}/`));
  const protectedPath = roleSegment || ANY_ROLE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!protectedPath) return NextResponse.next();

  if (!known) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  if (roleSegment && roleSegment !== known) {
    return NextResponse.redirect(new URL(`/${known}/dashboard`, req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/login",
    "/register",
    "/entrepreneur/:path*",
    "/investor/:path*",
    "/mentor/:path*",
    "/notifications/:path*",
    "/settings/:path*",
    "/messages/:path*",
  ],
};
