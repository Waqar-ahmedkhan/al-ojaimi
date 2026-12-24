import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest, SESSION_COOKIE_NAME } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (session) {
    await logAudit({
      actorName: `${session.fullName} (${session.username})`,
      actorRole: session.role,
      action: "LOGOUT",
      entityType: "User",
      entityId: session.userId,
      details: `Signed out (${session.username}).`,
    });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
