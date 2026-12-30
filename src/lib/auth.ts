import { sesiBerlaku } from "@/lib/aturan";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { isUserRole, ROLE_VALUES, users } from "@/db/schema";
import { periksaEnv } from "@/lib/env";

export { ROLE_VALUES as ROLES } from "@/db/schema";
export type Role = (typeof ROLE_VALUES)[number];
export type SessionUser = {
  id: string;
  tenantId: string;
  role: Role;
  platformAdmin: boolean;
  name: string;
  email: string;
  jenjang: string | null;
};

const COOKIE = "cendekarya_session";
function rahasia(): string {
  return periksaEnv().SESSION_SECRET;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}

function sign(payload: string): string {
  return createHmac("sha256", rahasia()).update(payload).digest("base64url");
}

export function createToken(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ userId, t: Date.now() })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function readToken(token: string): string | null {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (expected.length !== sig.length) return null;
  if (!timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as { userId?: string; t?: number };
    return sesiBerlaku(data.t) ? data.userId ?? null : null;
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: string) {
  const store = await cookies();
  store.set(COOKIE, createToken(userId), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(COOKIE);
}

export async function getSession(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;
  const userId = readToken(token);
  if (!userId) return null;
  const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const user = rows[0];
  if (!user) return null;
  if (!isUserRole(user.role)) return null;
  return {
    id: user.id,
    tenantId: user.tenantId,
    role: user.role,
    platformAdmin: user.platformAdmin,
    name: user.name,
    email: user.email,
    jenjang: user.jenjang,
  };
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) throw new HttpError(401, "Silakan masuk dulu.");
  return session;
}

export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const session = await requireUser();
  if (!roles.includes(session.role)) {
    throw new HttpError(403, "Peran Anda tidak memiliki akses ke aksi ini.");
  }
  return session;
}

export async function requirePlatformAdmin(): Promise<SessionUser> {
  const session = await requireRole("admin");
  if (!session.platformAdmin) throw new HttpError(403, "Akses khusus admin platform.");
  return session;
}

export function homePath(role: Role): string {
  if (role === "siswa") return "/siswa";
  if (role === "guru") return "/guru";
  if (role === "tenant") return "/tenant";
  return "/admin";
}
