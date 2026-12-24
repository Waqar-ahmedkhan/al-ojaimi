import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "pms_session";
const SECRET =
  process.env.AUTH_SECRET || "alojaimi-dmm-p6-control-session-secret-2026";
const PUBLIC_PATHS = [
  "/login",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/health",
  "/icon.svg",
  "/icon",
  "/apple-icon",
  "/apple-icon.png",
];

function decodeBase64UrlJson(
  segment: string
): { exp?: number; userId?: string } | null {
  try {
    const padded =
      segment.replace(/-/g, "+").replace(/_/g, "/") +
      "===".slice((segment.length + 3) % 4);
    const jsonStr = atob(padded);
    return JSON.parse(jsonStr) as { exp?: number; userId?: string };
  } catch {
    return null;
  }
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  const out = new Uint8Array(new ArrayBuffer(32));
  for (let i = 0; i < 32; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function verifyHmacSha256(encoded: string, sigHex: string): Promise<boolean> {
  try {
    const sigBytes = hexToBytes(sigHex);
    if (!sigBytes) return false;
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );
    return await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      enc.encode(encoded)
    );
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/images/") ||
    pathname === "/favicon.ico" ||
    PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  let hasValidSession = false;

  if (token) {
    const dotIdx = token.indexOf(".");
    if (dotIdx > 0) {
      const encoded = token.slice(0, dotIdx);
      const sig = token.slice(dotIdx + 1);
      const payload = decodeBase64UrlJson(encoded);
      if (
        payload?.userId &&
        payload?.exp &&
        payload.exp > Math.floor(Date.now() / 1000) &&
        sig.length === 64
      ) {
        hasValidSession = await verifyHmacSha256(encoded, sig);
      }
    }
  }

  if (!hasValidSession) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }
    const loginUrl = new URL("/login", request.url);
    const safeNext =
      pathname.startsWith("/") && !pathname.startsWith("//") ? pathname : "/";
    loginUrl.searchParams.set("next", safeNext);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|images/|favicon.ico|icon.svg|icon|apple-icon|apple-icon.png).*)",
  ],
};
