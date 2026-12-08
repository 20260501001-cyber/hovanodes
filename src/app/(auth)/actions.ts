"use server";

import { and, eq, gt } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { emailTokens, signupFingerprints, users } from "@/db/schema";
import { clientIp, createSession, destroySession, getCurrentUser } from "@/lib/auth";
import { str, type FormState } from "@/lib/form";
import { decrypt } from "@/lib/crypto";
import { mailLayout, sendMail, verifyTurnstile } from "@/lib/notify";
import { canonicalEmail, hashPassword, randomToken, sha256, verifyPassword, verifyTotp } from "@/lib/security";

// Basit, süreç içi deneme sınırı (IP başına 15 dakikada 10 hatalı giriş)
const attempts = new Map<string, { n: number; until: number }>();
function tooMany(ip: string) {
  const a = attempts.get(ip);
  return !!a && a.until > Date.now() && a.n >= 10;
}
function fail(ip: string) {
  const a = attempts.get(ip);
  if (!a || a.until < Date.now()) attempts.set(ip, { n: 1, until: Date.now() + 15 * 60_000 });
  else a.n++;
}

export async function sendVerifyMail(userId: string, email: string) {
  const token = randomToken();
  await db.insert(emailTokens).values({
    id: sha256(token),
    userId,
    purpose: "verify",
    expiresAt: new Date(Date.now() + 24 * 3600_000),
  });
  const url = `${process.env.APP_URL}/eposta-onay?token=${token}`;
  await sendMail(
    email,
    "E-posta adresinizi onaylayın",
    mailLayout("Hoş geldiniz!", "Hesabınızı onaylamak için aşağıdaki butona tıklayın. Link 24 saat geçerlidir.", {
      href: url,
      label: "E-postamı onayla",
    }),
  );
}

export async function register(_: FormState, fd: FormData): Promise<FormState> {
  const ip = await clientIp();
  const email = str(fd, "email").toLowerCase();
  const name = str(fd, "name");
  const password = str(fd, "password");
  if (!(await verifyTurnstile(str(fd, "cf-turnstile-response") || null, ip)))
    return { error: "Robot doğrulaması başarısız." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Geçerli bir e-posta girin." };
  if (password.length < 8) return { error: "Şifre en az 8 karakter olmalı." };
  if (!fd.get("terms")) return { error: "Kullanım şartlarını kabul etmelisiniz." };

  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (exists) return { error: "Bu e-posta ile kayıtlı bir hesap var." };

  const [user] = await db
    .insert(users)
    .values({ email, emailCanonical: canonicalEmail(email), name, passwordHash: await hashPassword(password) })
    .returning();
  await db.insert(signupFingerprints).values({ userId: user.id, ip, deviceHash: str(fd, "device") || null });
  await sendVerifyMail(user.id, email);
  await createSession(user.id);
  redirect("/panel");
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const ip = await clientIp();
  if (tooMany(ip)) return { error: "Çok fazla deneme. 15 dakika sonra tekrar deneyin." };
  const email = str(fd, "email").toLowerCase();
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!user?.passwordHash || !(await verifyPassword(str(fd, "password"), user.passwordHash))) {
    fail(ip);
    return { error: "E-posta veya şifre hatalı." };
  }
  if (user.bannedAt) return { error: "Hesabınız askıya alınmış. Destek ile iletişime geçin." };
  if (user.totpEnabled && user.totpSecret) {
    const code = str(fd, "code");
    if (!code) return { need2fa: true };
    if (!verifyTotp(decrypt(user.totpSecret), code)) {
      fail(ip);
      return { need2fa: true, error: "Doğrulama kodu hatalı. Uygulamadaki güncel kodu gir." };
    }
  }
  await db.insert(signupFingerprints).values({ userId: user.id, ip, deviceHash: str(fd, "device") || null });
  await createSession(user.id);
  const next = str(fd, "next");
  redirect(/^\/[a-z0-9/_-]*$/i.test(next) && !next.startsWith("//") ? next : user.roleId ? "/admin" : "/panel");
}

export async function logout() {
  await destroySession();
  redirect("/giris?cikis=1");
}

export async function verifyEmailToken(token: string): Promise<boolean> {
  const [row] = await db
    .select()
    .from(emailTokens)
    .where(and(eq(emailTokens.id, sha256(token)), eq(emailTokens.purpose, "verify"), gt(emailTokens.expiresAt, new Date())));
  if (!row) return false;
  await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, row.userId));
  await db.delete(emailTokens).where(eq(emailTokens.userId, row.userId));
  return true;
}

export async function resendVerify(): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Giriş yapın." };
  if (user.emailVerifiedAt) return { ok: "E-postanız zaten onaylı." };
  await sendVerifyMail(user.id, user.email);
  return { ok: "Onay e-postası tekrar gönderildi." };
}

export async function requestReset(_: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, "email").toLowerCase();
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (user) {
    const token = randomToken();
    await db.insert(emailTokens).values({
      id: sha256(token),
      userId: user.id,
      purpose: "reset",
      expiresAt: new Date(Date.now() + 3600_000),
    });
    await sendMail(
      email,
      "Şifre sıfırlama",
      mailLayout("Şifre sıfırlama", "Yeni şifre belirlemek için butona tıklayın. Link 1 saat geçerlidir.", {
        href: `${process.env.APP_URL}/sifre-sifirla?token=${token}`,
        label: "Şifremi sıfırla",
      }),
    );
  }
  return { ok: "Bu e-posta kayıtlıysa sıfırlama linki gönderildi." };
}

export async function resetPassword(_: FormState, fd: FormData): Promise<FormState> {
  const token = str(fd, "token");
  const password = str(fd, "password");
  if (password.length < 8) return { error: "Şifre en az 8 karakter olmalı." };
  if (fd.has("password2") && str(fd, "password2") !== password) return { error: "Şifreler birbiriyle aynı değil." };
  const [row] = await db
    .select()
    .from(emailTokens)
    .where(and(eq(emailTokens.id, sha256(token)), eq(emailTokens.purpose, "reset"), gt(emailTokens.expiresAt, new Date())));
  if (!row) return { error: "Link geçersiz veya süresi dolmuş." };
  await db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, row.userId));
  await db.delete(emailTokens).where(eq(emailTokens.id, row.id));
  return { ok: "Şifreniz güncellendi. Giriş yapabilirsiniz." };
}
