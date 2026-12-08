import { and, eq, gt } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { roles, sessions, users } from "@/db/schema";
import { randomToken, sha256 } from "./security";

const COOKIE = "hova_session";
const SESSION_DAYS = 30;

export const PERMISSIONS = {
  "admin.access": "Admin paneline giriş",
  "users.manage": "Kullanıcıları yönet",
  "services.manage": "Hizmetleri yönet",
  "billing.manage": "Fatura ve kuponları yönet",
  "products.manage": "Ürünleri yönet",
  "tickets.reply": "Destek taleplerini yanıtla",
  "settings.manage": "Ayarlar, bağlantılar ve roller",
} as const;
export type Permission = keyof typeof PERMISSIONS;

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "0.0.0.0";
}

export async function createSession(userId: string) {
  const token = randomToken();
  const h = await headers();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.insert(sessions).values({
    id: sha256(token),
    userId,
    ip: await clientIp(),
    userAgent: h.get("user-agent") ?? null,
    expiresAt,
  });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    // AFK alt alan adının (afk.domain.com) aynı oturumu okuyabilmesi için örn. ".hovanodes.com"
    ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, sha256(token)));
  jar.set(COOKIE, "", { path: "/", maxAge: 0, ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}) });
}

export type CurrentUser = typeof users.$inferSelect & { permissions: string[]; roleName: string | null };

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? userFromToken(token) : null;
});

/** Ham oturum anahtarından kullanıcıyı bulur (AFK servisi SSO için). */
export async function userFromToken(token: string): Promise<CurrentUser | null> {
  const [row] = await db
    .select({ user: users, role: roles })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .leftJoin(roles, eq(users.roleId, roles.id))
    .where(and(eq(sessions.id, sha256(token)), gt(sessions.expiresAt, new Date())));
  if (!row || row.user.bannedAt) return null;
  return { ...row.user, permissions: row.role?.permissions ?? [], roleName: row.role?.name ?? null };
}

export function can(user: CurrentUser | null, perm: Permission) {
  return !!user && (user.permissions.includes("*") || user.permissions.includes(perm));
}

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/giris");
  return user;
}

export async function requirePermission(perm: Permission): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user, perm)) redirect("/panel");
  return user;
}
