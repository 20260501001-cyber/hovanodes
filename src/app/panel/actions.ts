"use server";

import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import {
  coupons,
  invoices,
  products,
  services,
  signupFingerprints,
  ticketMessages,
  tickets,
  users,
} from "@/db/schema";
import { clientIp, getCurrentUser, requireUser } from "@/lib/auth";
import { nextInvoiceNumber } from "@/lib/billing";
import { decrypt, encrypt } from "@/lib/crypto";
import { CYCLES, type Cycle } from "@/lib/currency";
import { str, type FormState } from "@/lib/form";
import { audit, notifyDiscord } from "@/lib/notify";
import { dnsExists, subdomainDomain, validSubdomain } from "@/lib/cloudflare";
import { createCheckout } from "@/lib/polar";
import { trialAllowed } from "@/lib/rules";
import { enqueue } from "@/lib/queue";
import { freeClaimDecision } from "@/lib/rules";
import { generateTotpSecret, hashPassword, isDisposableEmail, verifyPassword, verifyTotp } from "@/lib/security";
import { getBool, getNumber, getSetting } from "@/lib/settings";
import { pickSoftware } from "@/lib/software";
import { validVersion } from "@/lib/mc-versions";

const pickVersion = (fd: FormData) => {
  const v = str(fd, "gameVersion");
  return v && v !== "latest" && validVersion(v) ? v : null;
};

/** Siparişte seçilen subdomain'i doğrular. Cloudflare ayarlı değilse null döner. */
async function pickSubdomain(fd: FormData, category: string): Promise<{ name: string | null } | { error: string }> {
  if (category !== "minecraft" || !(await subdomainDomain())) return { name: null };
  const name = str(fd, "subdomain").toLowerCase();
  if (!name) return { name: null };
  const err = validSubdomain(name);
  if (err) return { error: err };
  const [taken] = await db.select({ id: services.id }).from(services).where(eq(services.subdomain, name));
  if (taken || (await dnsExists(name).catch(() => true))) return { error: "Bu bağlantı adresi kullanılıyor." };
  return { name };
}

/* ---------- Sipariş ---------- */

export async function placeOrder(_: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const slug = str(fd, "slug");
  if (!user) redirect(`/giris?next=/siparis/${slug}`);

  const [product] = await db.select().from(products).where(and(eq(products.slug, slug), eq(products.visible, true)));
  if (!product) return { error: "Ürün bulunamadı." };
  if (product.isFree) redirect(product.category === "afk" ? "/afk/panel" : "/panel/ucretsiz");
  const cycle = str(fd, "cycle") as Cycle;
  if (!(cycle in CYCLES)) return { error: "Geçersiz dönem." };
  const price = product.pricesUsd[cycle];
  const polarProductId = product.polarProductIds[cycle];
  if (!price || !polarProductId) return { error: "Bu dönem için fiyat tanımlı değil." };
  if (product.stock !== null && product.stock <= 0) return { error: "Bu paket stokta yok." };

  let domain: string | null = null;
  if (product.category === "web_hosting") {
    domain = str(fd, "domain").toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domain)) return { error: "Geçerli bir alan adı girin (örn. siteniz.com)." };
  }

  const sub = await pickSubdomain(fd, product.category);
  if ("error" in sub) return { error: sub.error };
  const sw = await pickSoftware(product, str(fd, "software"));
  if ("error" in sw) return { error: sw.error };
  if (product.category === "minecraft" && fd.get("eula") !== "on") return { error: "Devam etmek için Minecraft EULA'yı kabul etmelisin." };

  let coupon: typeof coupons.$inferSelect | undefined;
  const code = str(fd, "coupon").toUpperCase();
  if (code) {
    [coupon] = await db.select().from(coupons).where(eq(coupons.code, code));
    if (
      !coupon ||
      (coupon.expiresAt && coupon.expiresAt < new Date()) ||
      (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses)
    )
      return { error: "Kupon geçersiz veya süresi dolmuş." };
  }
  let amount = price;
  if (coupon?.percentOff) amount = amount * (1 - coupon.percentOff / 100);
  if (coupon?.amountOffUsd) amount = Math.max(0, amount - Number(coupon.amountOffUsd));

  const [service] = await db
    .insert(services)
    .values({ userId: user.id, productId: product.id, billingCycle: cycle, domain, subdomain: sub.name, softwareId: sw.id, gameVersion: pickVersion(fd), eulaAcceptedAt: product.category === "minecraft" ? new Date() : null })
    .returning();
  const [invoice] = await db
    .insert(invoices)
    .values({
      number: await nextInvoiceNumber(),
      userId: user.id,
      serviceId: service.id,
      amountUsd: amount.toFixed(2),
      couponId: coupon?.id,
      dueAt: new Date(),
    })
    .returning();
  if (product.stock !== null) {
    await db.update(products).set({ stock: sql`${products.stock} - 1` }).where(eq(products.id, product.id));
  }

  let url: string;
  try {
    const checkout = await createCheckout({
      productId: polarProductId,
      email: user.email,
      externalCustomerId: user.id,
      metadata: { invoiceId: invoice.id, serviceId: service.id },
      successUrl: `${process.env.APP_URL}/panel/faturalar?odeme=tamam`,
      returnUrl: `${process.env.APP_URL}/panel/market/${slug}`,
      discountId: coupon?.polarDiscountId,
    });
    await db.update(invoices).set({ polarCheckoutId: checkout.id }).where(eq(invoices.id, invoice.id));
    url = checkout.url;
  } catch (e) {
    console.error(e);
    // Yarım kalan siparişi geri al: fatura, hizmet ve stok
    await db.delete(invoices).where(eq(invoices.id, invoice.id));
    await db.delete(services).where(eq(services.id, service.id));
    if (product.stock !== null) await db.update(products).set({ stock: sql`${products.stock} + 1` }).where(eq(products.id, product.id));
    return { error: "Ödeme sayfası şu an açılamadı. Birkaç dakika sonra tekrar dene, sorun sürerse destek talebi aç." };
  }
  redirect(url);
}

/** Ödenmemiş bir faturayı tekrar ödemeye gönderir. */
export async function payInvoice(invoiceId: string) {
  const user = await requireUser();
  const [row] = await db
    .select({ invoice: invoices, product: products, service: services })
    .from(invoices)
    .innerJoin(services, eq(invoices.serviceId, services.id))
    .innerJoin(products, eq(services.productId, products.id))
    .where(and(eq(invoices.id, invoiceId), eq(invoices.userId, user.id), eq(invoices.status, "unpaid")));
  if (!row) redirect("/panel/faturalar");
  const productId = row.product.polarProductIds[(row.service.billingCycle ?? "monthly") as Cycle];
  const checkout = await createCheckout({
    productId,
    email: user.email,
    externalCustomerId: user.id,
    metadata: { invoiceId: row.invoice.id, serviceId: row.service.id },
    successUrl: `${process.env.APP_URL}/panel/faturalar?odeme=tamam`,
    returnUrl: `${process.env.APP_URL}/panel/faturalar`,
  });
  redirect(checkout.url);
}

/* ---------- Ücretsiz sunucu ---------- */

export async function claimFreeServer(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const ip = await clientIp();
  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.isFree, true), eq(products.category, "minecraft"), eq(products.visible, true)));
  if (!product) return { error: "Ücretsiz paket tanımlı değil." };

  // Bu hesap veya aynı kanonik e-postaya sahip başka bir hesap daha önce aldı mı?
  const sameEmailUsers = db.select({ id: users.id }).from(users).where(eq(users.emailCanonical, user.emailCanonical));
  // Admin hakkı sıfırladıysa bu tarihten önceki kullanımlar sayılmaz.
  const since = user.freeResetAt ?? new Date(0);
  const [claimed] = await db
    .select({ id: services.id })
    .from(services)
    .where(and(eq(services.productId, product.id), inArray(services.userId, sameEmailUsers), gt(services.createdAt, since)));

  // Aynı IP / cihazdan ücretsiz sunucu almış diğer hesaplar
  const myDevices = await db
    .select({ device: signupFingerprints.deviceHash })
    .from(signupFingerprints)
    .where(eq(signupFingerprints.userId, user.id));
  const deviceHashes = myDevices.map((d) => d.device).filter((d): d is string => !!d);
  const freeOwners = db
    .select({ id: services.userId })
    .from(services)
    .where(and(eq(services.productId, product.id), user.freeResetAt ? sql`not (${services.userId} = ${user.id} and ${services.createdAt} <= ${since.toISOString()})` : undefined));
  const [{ ipCount }] = await db
    .select({ ipCount: sql<number>`count(distinct ${signupFingerprints.userId})` })
    .from(signupFingerprints)
    .where(and(eq(signupFingerprints.ip, ip), inArray(signupFingerprints.userId, freeOwners)));
  const [{ devCount }] = deviceHashes.length
    ? await db
        .select({ devCount: sql<number>`count(distinct ${signupFingerprints.userId})` })
        .from(signupFingerprints)
        .where(and(inArray(signupFingerprints.deviceHash, deviceHashes), inArray(signupFingerprints.userId, freeOwners)))
    : [{ devCount: 0 }];

  const extra = (await getSetting("free.extraBlockedDomains")).split(",").filter(Boolean);
  const decision = freeClaimDecision({
    enabled: await getBool("free.enabled"),
    emailVerified: !!user.emailVerifiedAt,
    disposable: isDisposableEmail(user.email, extra),
    alreadyClaimed: !!claimed,
    sameIpClaims: Number(ipCount),
    maxPerIp: (await getNumber("free.maxPerIp")) || 1,
    sameDeviceClaims: Number(devCount),
  });
  if (!decision.ok) return { error: decision.error };

  const sub = await pickSubdomain(fd, "minecraft");
  if ("error" in sub) return { error: sub.error };
  const sw = await pickSoftware(product, str(fd, "software"));
  if ("error" in sw) return { error: sw.error };
  if (fd.get("eula") !== "on") return { error: "Devam etmek için Minecraft EULA'yı kabul etmelisin." };
  await db.insert(signupFingerprints).values({ userId: user.id, ip });
  const [service] = await db.insert(services).values({ userId: user.id, productId: product.id, subdomain: sub.name, softwareId: sw.id, gameVersion: pickVersion(fd), eulaAcceptedAt: new Date() }).returning();
  if (decision.review) {
    await db.update(users).set({ flaggedForReview: true }).where(eq(users.id, user.id));
    await notifyDiscord(`🚩 Ücretsiz sunucu onay bekliyor (aynı cihaz): ${user.email}`);
    await audit(user.id, "free.review", service.id);
    return { ok: "Talebiniz alındı. Kısa bir kontrolden sonra sunucunuz kurulacak." };
  }
  await enqueue("provision", { serviceId: service.id });
  await audit(user.id, "free.claim", service.id);
  redirect(`/panel/hizmet/${service.id}`);
}

/* ---------- Hesap ---------- */

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!user.passwordHash || !(await verifyPassword(str(fd, "current"), user.passwordHash)))
    return { error: "Mevcut şifre hatalı." };
  const next = str(fd, "next");
  if (next.length < 8) return { error: "Yeni şifre en az 8 karakter olmalı." };
  if (fd.has("next2") && str(fd, "next2") !== next) return { error: "Yeni şifreler birbiriyle aynı değil." };
  await db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, user.id));
  return { ok: "Şifreniz güncellendi." };
}

export async function startTotp(): Promise<FormState> {
  const user = await requireUser();
  if (user.totpEnabled) return { error: "2FA zaten açık." };
  await db.update(users).set({ totpSecret: encrypt(generateTotpSecret()) }).where(eq(users.id, user.id));
  revalidatePath("/panel/hesap");
  return { ok: "Uygulamanıza anahtarı ekleyin ve kodu girin." };
}

export async function confirmTotp(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!user.totpSecret) return { error: "Önce 2FA kurulumunu başlatın." };
  if (!verifyTotp(decrypt(user.totpSecret), str(fd, "code"))) return { error: "Kod hatalı." };
  await db.update(users).set({ totpEnabled: true }).where(eq(users.id, user.id));
  await audit(user.id, "2fa.enable");
  revalidatePath("/panel/hesap");
  return { ok: "İki adımlı doğrulama açıldı." };
}

export async function disableTotp(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!user.totpSecret || !verifyTotp(decrypt(user.totpSecret), str(fd, "code"))) return { error: "Kod hatalı." };
  await db.update(users).set({ totpEnabled: false, totpSecret: null }).where(eq(users.id, user.id));
  await audit(user.id, "2fa.disable");
  revalidatePath("/panel/hesap");
  return { ok: "İki adımlı doğrulama kapatıldı." };
}

/* ---------- Destek ---------- */

export async function createTicket(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const subject = str(fd, "subject");
  const body = str(fd, "body");
  if (subject.length < 3 || body.length < 10) return { error: "Konu ve mesajı doldurun." };
  const serviceId = str(fd, "serviceId") || null;
  const [t] = await db
    .insert(tickets)
    .values({ userId: user.id, subject, department: str(fd, "department") || "genel", priority: str(fd, "priority") || "normal", serviceId })
    .returning();
  await db.insert(ticketMessages).values({ ticketId: t.id, authorId: user.id, body });
  await notifyDiscord(`🎫 Yeni destek talebi: **${subject}** (${user.email})\n${process.env.APP_URL}/admin/destek/${t.id}`);
  redirect(`/panel/destek/${t.id}`);
}

export async function replyTicket(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const ticketId = str(fd, "ticketId");
  const body = str(fd, "body");
  if (body.length < 2) return { error: "Mesaj boş olamaz." };
  const [t] = await db.select().from(tickets).where(and(eq(tickets.id, ticketId), eq(tickets.userId, user.id)));
  if (!t) return { error: "Talep bulunamadı." };
  await db.insert(ticketMessages).values({ ticketId, authorId: user.id, body });
  await db.update(tickets).set({ status: "customer_reply" }).where(eq(tickets.id, ticketId));
  await notifyDiscord(`💬 Müşteri yanıtı: **${t.subject}** (${user.email})\n${process.env.APP_URL}/admin/destek/${t.id}`);
  revalidatePath(`/panel/destek/${ticketId}`);
  return { ok: "Yanıtınız gönderildi." };
}

export async function closeTicket(ticketId: string) {
  const user = await requireUser();
  await db.update(tickets).set({ status: "closed" }).where(and(eq(tickets.id, ticketId), eq(tickets.userId, user.id)));
  revalidatePath(`/panel/destek/${ticketId}`);
}

/* ---------- Premium deneme ---------- */

export async function startTrial(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!(await getBool("trial.enabled"))) return { error: "Deneme şu an kapalı." };
  if (!user.emailVerifiedAt) return { error: "Önce e-postanızı onaylayın." };
  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.slug, str(fd, "slug")), eq(products.visible, true), eq(products.isFree, false)));
  if (!product || product.category !== "minecraft") return { error: "Bu paket denenemez." };

  const [last] = await db
    .select({ createdAt: services.createdAt })
    .from(services)
    .where(and(eq(services.userId, user.id), eq(services.billingCycle, "trial"), gt(services.createdAt, user.freeResetAt ?? new Date(0))))
    .orderBy(sql`${services.createdAt} desc`)
    .limit(1);
  const cooldown = await getNumber("trial.cooldownDays");
  if (!trialAllowed(last?.createdAt ?? null, new Date(), cooldown)) return { error: `Deneme hakkın ${cooldown} günde bir yenilenir.` };
  const [active] = await db
    .select({ id: services.id })
    .from(services)
    .where(and(eq(services.userId, user.id), eq(services.billingCycle, "trial"), inArray(services.status, ["pending", "provisioning", "active"])));
  if (active) return { error: "Zaten aktif bir denemen var." };

  const hours = (await getNumber("trial.hours")) || 3;
  const sub = await pickSubdomain(fd, "minecraft");
  if ("error" in sub) return { error: sub.error };
  const sw = await pickSoftware(product, str(fd, "software"));
  if ("error" in sw) return { error: sw.error };
  if (fd.get("eula") !== "on") return { error: "Devam etmek için Minecraft EULA'yı kabul etmelisin." };
  const [service] = await db
    .insert(services)
    .values({
      userId: user.id,
      productId: product.id,
      softwareId: sw.id,
      gameVersion: pickVersion(fd),
      eulaAcceptedAt: new Date(),
      billingCycle: "trial",
      nextDueAt: new Date(Date.now() + hours * 3600_000),
      subdomain: sub.name,
    })
    .returning();
  await enqueue("provision", { serviceId: service.id });
  await audit(user.id, "trial.start", service.id, { product: product.slug });
  redirect(`/panel/hizmet/${service.id}`);
}
