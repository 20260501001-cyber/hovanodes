"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  announcements,
  coupons,
  invoices,
  nodes,
  products,
  providers,
  roles,
  services,
  ticketMessages,
  tickets,
  users,
} from "@/db/schema";
import { PERMISSIONS, requirePermission, type Permission } from "@/lib/auth";
import { encrypt } from "@/lib/crypto";
import { bool, num, str, type FormState } from "@/lib/form";
import { audit, mailLayout, sendMail } from "@/lib/notify";
import { enableMultipleSubscriptions } from "@/lib/polar";
import { syncProductToPolar } from "@/lib/polar-sync";
import * as ptero from "@/lib/providers/pterodactyl";
import * as plesk from "@/lib/providers/plesk";
import { pleskConfig, pteroConfig } from "@/lib/provisioning";
import { enqueue } from "@/lib/queue";
import { stuckPendingServices } from "@/lib/jobs";
import { SETTING_DEFS, setSetting, type SettingKey } from "@/lib/settings";

function parseJson<T>(raw: string, fallback: T): T {
  if (!raw) return fallback;
  return JSON.parse(raw) as T;
}

/* ---------- Ayarlar ---------- */

export async function saveSettings(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("settings.manage");
  for (const key of Object.keys(SETTING_DEFS) as SettingKey[]) {
    if (!fd.has(key)) continue;
    const value = str(fd, key);
    const def = SETTING_DEFS[key] as { secret?: boolean };
    if (def.secret && value === "") continue; // boş bırakılan gizli alan değişmez
    await setSetting(key, value);
  }
  await audit(me.id, "settings.update");
  revalidatePath("/admin/ayarlar");
  return { ok: "Ayarlar kaydedildi." };
}

/* ---------- Sağlayıcılar ve node'lar ---------- */

/** Pterodactyl adresini https://panel.site.com biçimine getirir. */
function normalizePteroUrl(raw: string) {
  let v = raw.trim();
  if (!v) return null;
  if (!/^https?:\/\//i.test(v)) v = "https://" + v;
  try {
    const u = new URL(v);
    return `${u.protocol}//${u.host}`;
  } catch {
    return null;
  }
}

async function describeTest(p: typeof providers.$inferSelect): Promise<FormState> {
  try {
    if (p.type === "pterodactyl") {
      const list = await ptero.listNodes(pteroConfig(p));
      return { ok: `Bağlantı başarılı. Node'lar: ${list.map((n) => `${n.name} (ID ${n.id})`).join(", ") || "henüz yok"}` };
    }
    const t = await plesk.testConnection(pleskConfig(p));
    return {
      ok: `Bağlantı başarılı: ${t.hostname} (Plesk ${t.version})${t.ip ? `, IP ${t.ip}` : ""}. Hizmet planları: ${t.plans.join(", ") || "plan bulunamadı, Plesk'te en az bir hizmet planı oluştur"}`,
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Bağlantı hatası" };
  }
}

export async function saveProvider(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("settings.manage");
  const id = str(fd, "id");
  const type = (str(fd, "type") === "plesk" ? "plesk" : "pterodactyl") as "pterodactyl" | "plesk";
  const baseUrl = type === "plesk" ? plesk.normalizePleskUrl(str(fd, "baseUrl")) : normalizePteroUrl(str(fd, "baseUrl"));
  const name = str(fd, "name");
  if (!name) return { error: "Bağlantıya bir ad ver." };
  if (!baseUrl) return { error: type === "plesk" ? "Plesk sunucusunun IP adresini ya da alan adını gir." : "Panel adresini gir (örn. panel.siteadin.com)." };
  const authMode = type === "plesk" && str(fd, "authMode") === "password" ? "password" : "key";
  const username = authMode === "password" ? str(fd, "username") || "admin" : null;
  const values = { type, name, baseUrl, enabled: bool(fd, "enabled"), authMode, username, verifyTls: type === "plesk" ? bool(fd, "verifyTls") : true };
  const apiKey = str(fd, "apiKey");
  const clientApiKey = type === "pterodactyl" ? str(fd, "clientApiKey") : "";
  if (type === "pterodactyl" && apiKey && !apiKey.startsWith("ptla_")) return { error: "Application API anahtarı ptla_ ile başlar. Admin > Application API sayfasından oluştur." };
  if (clientApiKey && !clientApiKey.startsWith("ptlc_")) return { error: "Client API anahtarı ptlc_ ile başlar. Hesap > API Credentials sayfasından oluştur." };

  let row: typeof providers.$inferSelect;
  if (id) {
    [row] = await db
      .update(providers)
      .set({
        ...values,
        ...(apiKey ? { apiKey: encrypt(apiKey) } : {}),
        ...(clientApiKey ? { clientApiKey: encrypt(clientApiKey) } : {}),
      })
      .where(eq(providers.id, id))
      .returning();
  } else {
    if (!apiKey) return { error: type === "plesk" ? (authMode === "password" ? "Plesk şifresini gir." : "Plesk secret key'i gir.") : "Application API anahtarını gir." };
    [row] = await db
      .insert(providers)
      .values({ ...values, apiKey: encrypt(apiKey), clientApiKey: clientApiKey ? encrypt(clientApiKey) : null })
      .returning();
  }
  // Plesk'te node kavramı yok; sipariş akışı için bağlantıya bir kayıt açılır.
  if (!id && type === "plesk") {
    await db.insert(nodes).values({ providerId: row.id, name: name, location: "TR", memoryMb: 1_000_000, diskMb: 10_000_000 });
  }
  await audit(me.id, id ? "provider.update" : "provider.create", values.name);
  revalidatePath("/admin/saglayicilar");
  // Kaydettikten sonra bağlantıyı hemen dene, sonucu göster.
  const t = await describeTest(row);
  return t?.ok ? { ok: "Kaydedildi. " + t.ok } : { error: "Kaydedildi ama bağlantı kurulamadı: " + (t?.error ?? "bilinmeyen hata") };
}

export async function testProvider(id: string): Promise<FormState> {
  await requirePermission("settings.manage");
  const [p] = await db.select().from(providers).where(eq(providers.id, id));
  if (!p) return { error: "Bulunamadı." };
  return describeTest(p);
}

export async function deleteProvider(id: string) {
  const me = await requirePermission("settings.manage");
  await db.delete(providers).where(eq(providers.id, id));
  await audit(me.id, "provider.delete", id);
  revalidatePath("/admin/saglayicilar");
}

export async function saveNode(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("settings.manage");
  const id = str(fd, "id");
  const values = {
    providerId: str(fd, "providerId"),
    externalId: num(fd, "externalId"),
    name: str(fd, "name"),
    location: str(fd, "location") || "TR",
    memoryMb: num(fd, "memoryMb") ?? 0,
    diskMb: num(fd, "diskMb") ?? 0,
    freeTier: bool(fd, "freeTier"),
    acceptingOrders: bool(fd, "acceptingOrders"),
  };
  if (!values.providerId || !values.name) return { error: "Sağlayıcı ve ad gerekli." };
  if (id) await db.update(nodes).set(values).where(eq(nodes.id, id));
  else await db.insert(nodes).values(values);
  await audit(me.id, id ? "node.update" : "node.create", values.name);
  revalidatePath("/admin/saglayicilar");
  return { ok: "Node kaydedildi." };
}

export async function deleteNode(id: string) {
  const me = await requirePermission("settings.manage");
  const [used] = await db.select({ id: services.id }).from(services).where(and(eq(services.nodeId, id), inArray(services.status, ["active", "suspended", "provisioning"])));
  if (used) return;
  await db.delete(nodes).where(eq(nodes.id, id));
  await audit(me.id, "node.delete", id);
  revalidatePath("/admin/saglayicilar");
}

/* ---------- Ürünler ---------- */

const PRODUCT_FORM_KEYS = ["memory", "disk", "cpu", "databases", "backups", "allocations", "popular", "software", "defaultSoftware"];

export async function saveProduct(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("products.manage");
  const id = str(fd, "id");
  let specs: Record<string, unknown>, polarProductIds: Record<string, string>;
  try {
    specs = parseJson(str(fd, "specs"), {});
    polarProductIds = parseJson(str(fd, "polarProductIds") || "{}", {});
  } catch {
    return { error: "Özellikler (JSON) alanı hatalı. Virgülleri ve tırnakları kontrol et." };
  }
  // Kaynaklar ve yazılımlar formdaki ayrı kutulardan gelir; JSON yalnızca ek özellikler içindir.
  for (const k of PRODUCT_FORM_KEYS) delete specs[k];
  const gb = (k: string) => {
    const v = num(fd, k);
    return v !== null && v > 0 ? Math.round(v * 1024) : undefined;
  };
  const int = (k: string) => {
    const v = num(fd, k);
    return v !== null && v >= 0 ? Math.round(v) : undefined;
  };
  const resources: Record<string, unknown> = {
    memory: gb("res_memory"),
    disk: gb("res_disk"),
    cpu: int("res_cpu"),
    databases: int("res_databases"),
    backups: int("res_backups"),
    allocations: int("res_allocations"),
  };
  for (const [k, v] of Object.entries(resources)) if (v !== undefined) specs[k] = v;
  if (bool(fd, "popular")) specs.popular = true;
  const software = fd.getAll("software").map(String).filter(Boolean);
  if (software.length) specs.software = software;
  const defSw = str(fd, "defaultSoftware");
  if (defSw && (!software.length || software.includes(defSw))) specs.defaultSoftware = defSw;
  // Fiyatlar artık ayrı kutulardan gelir; boş bırakılan dönem satılmaz.
  const pricesUsd: Record<string, number> = {};
  for (const c of ["monthly", "quarterly", "yearly"]) {
    const v = num(fd, "price_" + c);
    if (v !== null && v > 0) pricesUsd[c] = Math.round(v * 100) / 100;
  }
  const values = {
    category: str(fd, "category") as "minecraft" | "web_hosting" | "discord_bot" | "afk",
    slug: str(fd, "slug").toLowerCase(),
    name: str(fd, "name"),
    description: str(fd, "description") || null,
    specs,
    pricesUsd,
    polarProductIds,
    isFree: bool(fd, "isFree"),
    stock: num(fd, "stock"),
    visible: bool(fd, "visible"),
    sortOrder: num(fd, "sortOrder") ?? 0,
  };
  if (!/^[a-z0-9-]+$/.test(values.slug) || !values.name) return { error: "Ad ve geçerli bir kısa ad (yalnızca küçük harf, rakam ve tire) girin." };
  if (!values.isFree && !Object.keys(pricesUsd).length) return { error: "Ücretli paket için en az bir dönem fiyatı gir." };
  let productId = id;
  try {
    if (id) await db.update(products).set(values).where(eq(products.id, id));
    else [{ id: productId }] = await db.insert(products).values(values).returning({ id: products.id });
  } catch {
    return { error: "Bu kısa ad başka bir üründe kullanılıyor." };
  }
  await audit(me.id, id ? "product.update" : "product.create", values.slug);
  revalidatePath("/admin/urunler");
  revalidatePath("/");
  if (bool(fd, "syncPolar") && !values.isFree) {
    try {
      const r = await syncProductToPolar(productId);
      return { ok: `Kaydedildi. Polar: ${r.created} ürün oluşturuldu, ${r.updated} güncellendi${r.archived ? `, ${r.archived} arşivlendi` : ""}.` };
    } catch (e) {
      console.error("[polar sync]", e);
      return { error: `Ürün kaydedildi ama Polar'a gönderilemedi: ${(e as Error).message.slice(0, 200)}` };
    }
  }
  return { ok: "Kaydedildi." };
}

/** Tek ürünü ya da (id boşsa) tüm ücretli ürünleri Polar'a gönderir. */
export async function syncPolarProducts(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("products.manage");
  const id = str(fd, "id");
  const list = id ? [{ id }] : await db.select({ id: products.id }).from(products).where(eq(products.isFree, false));
  let created = 0,
    updated = 0;
  try {
    for (const p of list) {
      const r = await syncProductToPolar(p.id);
      created += r.created;
      updated += r.updated;
    }
  } catch (e) {
    console.error("[polar sync]", e);
    return { error: `Polar'a gönderilemedi: ${(e as Error).message.slice(0, 200)}` };
  }
  await audit(me.id, "product.polarSync", id || "all", { created, updated });
  revalidatePath("/admin/urunler");
  return { ok: `Polar güncel: ${created} ürün oluşturuldu, ${updated} ürün güncellendi.` };
}

/* ---------- Kullanıcılar ---------- */

export async function setUserRole(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("settings.manage");
  const userId = str(fd, "userId");
  const roleId = str(fd, "roleId") || null;
  if (userId === me.id) return { error: "Kendi rolünüzü değiştiremezsiniz." };
  await db.update(users).set({ roleId }).where(eq(users.id, userId));
  await audit(me.id, "user.role", userId, { roleId });
  revalidatePath("/admin/kullanicilar");
  return { ok: "Rol güncellendi." };
}

export async function toggleBan(userId: string) {
  const me = await requirePermission("users.manage");
  if (userId === me.id) return;
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) return;
  await db.update(users).set({ bannedAt: u.bannedAt ? null : new Date() }).where(eq(users.id, userId));
  await audit(me.id, u.bannedAt ? "user.unban" : "user.ban", userId);
  revalidatePath("/admin/kullanicilar");
}

/** Kullanıcının ücretsiz sunucu ve deneme hakkını sıfırlar (test ya da destek için). Eski kayıtlar silinmez, sadece sayılmaz. */
export async function resetFreeClaims(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("users.manage");
  const userId = str(fd, "userId");
  const [u] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, userId));
  if (!u) return { error: "Kullanıcı bulunamadı." };
  await db.update(users).set({ freeResetAt: new Date() }).where(eq(users.id, userId));
  await audit(me.id, "user.freeReset", u.email);
  const active = await db
    .select({ id: services.id })
    .from(services)
    .innerJoin(products, eq(services.productId, products.id))
    .where(
      and(
        eq(services.userId, userId),
        inArray(services.status, ["pending", "provisioning", "active", "suspended"]),
        sql`(${products.isFree} or ${services.billingCycle} = 'trial')`,
      ),
    );
  revalidatePath("/admin/kullanicilar");
  return {
    ok: active.length
      ? `Hak sıfırlandı. Hâlâ ${active.length} açık ücretsiz/deneme sunucusu var; yenisini alabilmesi için Hizmetler'den onu sil.`
      : "Ücretsiz sunucu ve deneme hakkı sıfırlandı.",
  };
}

export async function approveFlagged(userId: string) {
  const me = await requirePermission("users.manage");
  await db.update(users).set({ flaggedForReview: false }).where(eq(users.id, userId));
  const pending = await db
    .select({ id: services.id })
    .from(services)
    .innerJoin(products, eq(services.productId, products.id))
    .where(and(eq(services.userId, userId), eq(services.status, "pending"), eq(products.isFree, true)));
  for (const s of pending) await enqueue("provision", { serviceId: s.id });
  await audit(me.id, "user.approve", userId);
  revalidatePath("/admin/kullanicilar");
}

export async function rejectFlagged(userId: string) {
  const me = await requirePermission("users.manage");
  await db.update(users).set({ flaggedForReview: false }).where(eq(users.id, userId));
  const pending = await db
    .select({ id: services.id })
    .from(services)
    .innerJoin(products, eq(services.productId, products.id))
    .where(and(eq(services.userId, userId), eq(services.status, "pending"), eq(products.isFree, true)));
  for (const s of pending) await db.update(services).set({ status: "terminated", suspendReason: "Çoklu hesap" }).where(eq(services.id, s.id));
  await audit(me.id, "user.reject", userId);
  revalidatePath("/admin/kullanicilar");
}

/* ---------- Hizmetler ---------- */

export async function serviceAction(serviceId: string, action: "provision" | "suspend" | "unsuspend" | "terminate") {
  const me = await requirePermission("services.manage");
  await enqueue(action, { serviceId, actorId: me.id, reason: "Yönetici işlemi" });
  revalidatePath("/admin/hizmetler");
}

/** Bekliyor'da kalmış (ödenmiş / onay beklemeyen ücretsiz) tüm hizmetleri kuruluma gönderir. */
export async function provisionStuck(): Promise<FormState> {
  const me = await requirePermission("services.manage");
  const ids = await stuckPendingServices(new Date(), { minAgeMs: 60_000 });
  for (const serviceId of ids) await enqueue("provision", { serviceId, actorId: me.id });
  await audit(me.id, "service.provision_stuck", undefined, { count: ids.length });
  revalidatePath("/admin/hizmetler");
  return ids.length ? { ok: `${ids.length} hizmet kuruluma gönderildi.` } : { ok: "Kurulmayı bekleyen hizmet yok." };
}

export async function extendService(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("services.manage");
  const serviceId = str(fd, "serviceId");
  const date = new Date(str(fd, "nextDueAt"));
  if (isNaN(date.getTime())) return { error: "Geçersiz tarih." };
  await db.update(services).set({ nextDueAt: date, reminderSentAt: null }).where(eq(services.id, serviceId));
  await audit(me.id, "service.due", serviceId, { nextDueAt: date.toISOString() });
  revalidatePath("/admin/hizmetler");
  return { ok: "Vade güncellendi." };
}

/* ---------- Faturalar ve kuponlar ---------- */

export async function markInvoicePaid(invoiceId: string) {
  const me = await requirePermission("billing.manage");
  const [inv] = await db.select().from(invoices).where(eq(invoices.id, invoiceId));
  if (!inv || inv.status !== "unpaid") return;
  await db.update(invoices).set({ status: "paid", paidAt: new Date() }).where(eq(invoices.id, invoiceId));
  if (inv.serviceId) await enqueue("provision", { serviceId: inv.serviceId });
  await audit(me.id, "invoice.manual_paid", invoiceId);
  revalidatePath("/admin/faturalar");
}

export async function cancelInvoice(invoiceId: string) {
  const me = await requirePermission("billing.manage");
  await db.update(invoices).set({ status: "cancelled" }).where(and(eq(invoices.id, invoiceId), eq(invoices.status, "unpaid")));
  await audit(me.id, "invoice.cancel", invoiceId);
  revalidatePath("/admin/faturalar");
}

export async function saveCoupon(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("billing.manage");
  const code = str(fd, "code").toUpperCase();
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) return { error: "Kod 3-32 karakter, harf/rakam olmalı." };
  const amountOff = num(fd, "amountOffUsd");
  const expires = str(fd, "expiresAt");
  try {
    await db.insert(coupons).values({
      code,
      percentOff: num(fd, "percentOff"),
      amountOffUsd: amountOff !== null ? amountOff.toFixed(2) : null,
      polarDiscountId: str(fd, "polarDiscountId") || null,
      maxUses: num(fd, "maxUses"),
      expiresAt: expires ? new Date(expires) : null,
    });
  } catch {
    return { error: "Bu kod zaten var." };
  }
  await audit(me.id, "coupon.create", code);
  revalidatePath("/admin/kuponlar");
  return { ok: "Kupon eklendi." };
}

export async function deleteCoupon(id: string) {
  const me = await requirePermission("billing.manage");
  await db.delete(coupons).where(eq(coupons.id, id));
  await audit(me.id, "coupon.delete", id);
  revalidatePath("/admin/kuponlar");
}

/* ---------- Destek ---------- */

export async function staffReply(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("tickets.reply");
  const ticketId = str(fd, "ticketId");
  const body = str(fd, "body");
  if (body.length < 2) return { error: "Mesaj boş olamaz." };
  const [t] = await db
    .select({ t: tickets, email: users.email })
    .from(tickets)
    .innerJoin(users, eq(tickets.userId, users.id))
    .where(eq(tickets.id, ticketId));
  if (!t) return { error: "Talep bulunamadı." };
  await db.insert(ticketMessages).values({ ticketId, authorId: me.id, body });
  await db.update(tickets).set({ status: "answered", assignedTo: t.t.assignedTo ?? me.id }).where(eq(tickets.id, ticketId));
  await sendMail(
    t.email,
    `Destek talebiniz yanıtlandı: ${t.t.subject}`,
    mailLayout("Talebiniz yanıtlandı", "Destek ekibimiz talebinize yanıt verdi.", {
      href: `${process.env.APP_URL}/panel/destek/${ticketId}`,
      label: "Yanıtı görüntüle",
    }),
  );
  revalidatePath(`/admin/destek/${ticketId}`);
  return { ok: "Yanıt gönderildi." };
}

export async function staffCloseTicket(ticketId: string) {
  await requirePermission("tickets.reply");
  await db.update(tickets).set({ status: "closed" }).where(eq(tickets.id, ticketId));
  revalidatePath(`/admin/destek/${ticketId}`);
}

/* ---------- Roller ---------- */

export async function saveRole(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("settings.manage");
  const name = str(fd, "name");
  if (!name) return { error: "Rol adı gerekli." };
  const perms = (Object.keys(PERMISSIONS) as Permission[]).filter((p) => fd.get(p) === "on");
  const id = str(fd, "id");
  try {
    if (id) await db.update(roles).set({ name, permissions: perms }).where(eq(roles.id, id));
    else await db.insert(roles).values({ name, permissions: ["admin.access", ...perms.filter((p) => p !== "admin.access")] });
  } catch {
    return { error: "Bu isimde bir rol var." };
  }
  await audit(me.id, "role.save", name, { perms });
  revalidatePath("/admin/roller");
  return { ok: "Rol kaydedildi." };
}

export async function deleteRole(id: string) {
  const me = await requirePermission("settings.manage");
  const [used] = await db.select({ id: users.id }).from(users).where(eq(users.roleId, id));
  const [r] = await db.select().from(roles).where(eq(roles.id, id));
  if (used || r?.permissions.includes("*")) return;
  await db.delete(roles).where(eq(roles.id, id));
  await audit(me.id, "role.delete", id);
  revalidatePath("/admin/roller");
}

/* ---------- Duyurular ---------- */

export async function saveAnnouncement(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("settings.manage");
  const title = str(fd, "title");
  const body = str(fd, "body");
  if (!title || !body) return { error: "Başlık ve metin gerekli." };
  await db.insert(announcements).values({ title, body, published: bool(fd, "published") });
  await audit(me.id, "announcement.create", title);
  revalidatePath("/admin/duyurular");
  return { ok: "Duyuru eklendi." };
}

export async function toggleAnnouncement(id: string) {
  await requirePermission("settings.manage");
  const [a] = await db.select().from(announcements).where(eq(announcements.id, id));
  if (a) await db.update(announcements).set({ published: !a.published }).where(eq(announcements.id, id));
  revalidatePath("/admin/duyurular");
}

/** Polar'da müşteri başına birden fazla aboneliğe izin verir. */
export async function polarAllowMultiple(): Promise<FormState> {
  const me = await requirePermission("products.manage");
  try {
    await enableMultipleSubscriptions();
    await audit(me.id, "polar.multiSubs");
    revalidatePath("/admin/urunler");
    return { ok: "Polar'da çoklu abonelik açıldı. Müşteriler artık birden fazla sunucu alabilir." };
  } catch (e) {
    console.error("[polar multi]", e);
    return {
      error:
        "Otomatik açılamadı (token'da organizations:write izni yok olabilir). Polar panelinde Settings > Subscriptions > Allow multiple subscriptions seçeneğini aç.",
    };
  }
}
