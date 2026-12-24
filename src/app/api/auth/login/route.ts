import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const MAX_FAILED_ATTEMPTS = 12;
const WINDOW_MS = 15 * 60 * 1000;
const failedAttempts = new Map<string, number[]>();

function getRateLimitKey(req: NextRequest, username: string): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  return `${fwd}:${username}`;
}

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const recent = (failedAttempts.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length === 0) failedAttempts.delete(key);
  else failedAttempts.set(key, recent);
  return recent.length >= MAX_FAILED_ATTEMPTS;
}

function recordFailure(key: string) {
  const now = Date.now();
  const recent = (failedAttempts.get(key) || []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  failedAttempts.set(key, recent);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!username || !password) {
      return NextResponse.json({ error: "Username and password are required." }, { status: 400 });
    }

    const limitKey = getRateLimitKey(req, username);
    if (isRateLimited(limitKey)) {
      return NextResponse.json(
        { error: "Too many failed login attempts. Please wait 15 minutes and try again." },
        { status: 429 }
      );
    }

    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || user.archivedAt) {
      recordFailure(limitKey);
      await logAudit({
        actorName: username,
        actorRole: "ANONYMOUS",
        action: "LOGIN_FAILED",
        entityType: "User",
        details: `Failed login attempt for username '${username}'.`,
      });
      return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    }

    const valid = verifyPassword(password, user.passwordHash);
    if (!valid) {
      recordFailure(limitKey);
      await logAudit({
        actorName: `${user.fullName} (${user.username})`,
        actorRole: user.role,
        action: "LOGIN_FAILED",
        entityType: "User",
        entityId: user.id,
        details: "Invalid password supplied.",
      });
      return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    }

    failedAttempts.delete(limitKey);

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = createSessionToken({
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      assignedProjectIds: user.assignedProjectIds,
    });

    await logAudit({
      actorName: `${user.fullName} (${user.username})`,
      actorRole: user.role,
      action: "LOGIN",
      entityType: "User",
      entityId: user.id,
      details: `Signed in successfully as ${user.username}.`,
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        assignedProjectIds: user.assignedProjectIds,
      },
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      secure: process.env.NODE_ENV === "production" && req.nextUrl.protocol === "https:",
    });
    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Authentication service error." }, { status: 500 });
  }
}
