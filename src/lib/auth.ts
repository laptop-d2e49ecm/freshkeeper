import crypto from "crypto";
import { cookies, headers } from "next/headers";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";
import { AppError } from "./errors";

export const SESSION_COOKIE_NAME = "fk_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14; // 14 天

const WEAK_SECRETS = new Set([
  "replace-with-at-least-32-bytes-random-hex-secret",
  "secret",
  "default",
  "freshkeeper-dev-secret",
  "changeme",
]);

function getSessionSecret(): string {
  const raw = process.env.SESSION_SECRET?.trim() ?? "";
  if (Buffer.byteLength(raw, "utf8") < 32 || WEAK_SECRETS.has(raw)) {
    throw new AppError(
      500,
      "AUTH_CONFIG_ERROR",
      "服务端会话密钥未正确配置，请联系管理员检查 SESSION_SECRET"
    );
  }
  return raw;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) {
    return false;
  }
  return crypto.timingSafeEqual(expected, actual);
}

interface SessionPayload {
  uid: string;
  exp: number;
}

export function signSessionToken(userId: string): string {
  const secret = getSessionSecret();
  const payload: SessionPayload = {
    uid: userId,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const dot = token.indexOf(".");
  if (dot <= 0 || dot === token.length - 1) return null;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);

  let secret: string;
  try {
    secret = getSessionSecret();
  } catch {
    return null;
  }

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (
      !parsed ||
      typeof parsed.uid !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: string): Promise<string> {
  const token = signSessionToken(userId);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return token;
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export interface AuthUser {
  id: string;
  username: string;
}

export async function getCurrentUser(
  db: PrismaClient = prisma
): Promise<AuthUser | null> {
  let token: string | undefined;

  try {
    const headerStore = await headers();
    const authHeader = headerStore.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    }
  } catch {
    // 非请求上下文或无 headers 时回退 cookie
  }

  if (!token) {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  }

  if (!token) return null;

  const payload = verifySessionToken(token);
  if (!payload) return null;

  const user = await db.user.findUnique({
    where: { id: payload.uid },
    select: { id: true, username: true },
  });
  return user;
}

/**
 * FR-01-01 / NFR-01：所有业务接口统一调用此门禁，未进入本人账户一律拦截
 */
export async function requireAuthUser(
  db: PrismaClient = prisma
): Promise<AuthUser> {
  const user = await getCurrentUser(db);
  if (!user) {
    throw new AppError(
      401,
      "UNAUTHORIZED",
      "请先进入本人账户后再查看或维护记录"
    );
  }
  return user;
}
