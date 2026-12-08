"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { marketItems, marketPurchases, users, withdrawals } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import { num, str, type FormState } from "@/lib/form";
import { audit } from "@/lib/notify";
import { createCheckout } from "@/lib/polar";
import { getSetting, hasSetting } from "@/lib/settings";
import { syncMarketItemToPolar } from "@/lib/polar-sync";
import { adjustBalance, buyMarketItem, rejectWithdrawal, requestWithdrawal } from "@/lib/wallet";

export async function buyItem(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = str(fd, "itemId");
  const r = await buyMarketItem(user.id, id);
  if ("error" in r) return { error: r.error };
  revalidatePath("/pazar", "layout");
  return { ok: "Satın alındı. İndirme bağlantısı açıldı." };
}

/** Pazar ürününü kartla (Polar) satın al. */
export async function buyItemCard(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = str(fd, "itemId");
  const [item] = await db.select().from(marketItems).where(and(eq(marketItems.id, id), eq(marketItems.status, "approved")));
  if (!item) return { error: "Ürün bulunamadı." };
  if (item.sellerId === user.id) return { error: "Kendi ürününü satın alamazsın." };
  const [owned] = await db
    .select({ id: marketPurchases.id })
    .from(marketPurchases)
    .where(and(eq(marketPurchases.itemId, id), eq(marketPurchases.buyerId, user.id)));
  if (owned) return { error: "Bu ürüne zaten sahipsin." };
  let url: string;
  try {
    const productId = item.polarProductId ?? (await syncMarketItemToPolar(item.id));
    if (!productId) return { error: "Bu ürün için kartla ödeme açık değil." };
    const c = await createCheckout({
      productId,
      email: user.email,
      externalCustomerId: user.id,
      metadata: { marketItemId: item.id, buyerId: user.id },
      successUrl: `${process.env.APP_URL}/pazar/${item.slug}?odeme=tamam`,
      returnUrl: `${process.env.APP_URL}/pazar/${item.slug}`,
    });
    url = c.url;
  } catch (e) {
    console.error("[market checkout]", e);
    return { error: "Ödeme sayfası şu an açılamadı. Bakiye ile almayı deneyebilirsin." };
  }
  redirect(url);
}

export async function topup(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const amount = str(fd, "amount");
  let map: Record<string, string> = {};
  try {
    map = JSON.parse(await getSetting("wallet.topupProducts"));
  } catch {}
  const productId = map[amount];
  if (!productId) return { error: "Bu tutar için ödeme ürünü tanımlı değil." };
  let url: string;
  try {
    const c = await createCheckout({
      productId,
      email: user.email,
      externalCustomerId: user.id,
      metadata: { topupUsd: amount, userId: user.id },
      successUrl: `${process.env.APP_URL}/panel/bakiye?odeme=tamam`,
      returnUrl: `${process.env.APP_URL}/panel/bakiye`,
    });
    url = c.url;
  } catch (e) {
    console.error(e);
    return { error: "Ödeme sayfası açılamadı." };
  }
  redirect(url);
}

export async function withdraw(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const r = await requestWithdrawal(user.id, num(fd, "amount") ?? 0, str(fd, "details").slice(0, 300));
  if ("error" in r) return { error: r.error };
  revalidatePath("/panel/bakiye");
  return { ok: "Talebin alındı, en geç 3 iş günü içinde ödenir." };
}

/* ---------- Admin ---------- */

export async function setItemStatus(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("products.manage");
  const id = str(fd, "id");
  const status = str(fd, "status") as "approved" | "rejected" | "hidden" | "pending";
  if (!["approved", "rejected", "hidden", "pending"].includes(status)) return { error: "Geçersiz durum." };
  await db.update(marketItems).set({ status, rejectReason: str(fd, "reason") || null }).where(eq(marketItems.id, id));
  await audit(me.id, "market.status", id, { status });
  revalidatePath("/admin/pazar");
  // Onaylanan ücretli ürün için Polar'da tek seferlik ürün aç; gizlenen/reddedilen ürünü Polar'da arşivle.
  if (await hasSetting("polar.accessToken")) {
    try {
      const pid = await syncMarketItemToPolar(id);
      if (pid && status === "approved") return { ok: "Onaylandı, Polar ürünü hazır. Alıcılar artık kartla da ödeyebilir." };
    } catch (e) {
      console.error("[market polar]", e);
      return { ok: "Durum güncellendi ama Polar ürünü oluşturulamadı. Ayarlar > Polar bölümünü kontrol et." };
    }
  }
  return { ok: "Güncellendi." };
}

export async function revealDetails(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("billing.manage");
  const [w] = await db.select().from(withdrawals).where(eq(withdrawals.id, str(fd, "id")));
  if (!w) return { error: "Bulunamadı." };
  await audit(me.id, "withdraw.reveal", w.id);
  return { ok: decrypt(w.details) };
}

export async function processWithdrawal(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("billing.manage");
  const id = str(fd, "id");
  const note = str(fd, "note");
  if (str(fd, "op") === "paid") {
    await db
      .update(withdrawals)
      .set({ status: "paid", adminNote: note || null, processedAt: new Date() })
      .where(and(eq(withdrawals.id, id), eq(withdrawals.status, "pending")));
  } else {
    await rejectWithdrawal(id, note || "Reddedildi");
  }
  await audit(me.id, "withdraw." + str(fd, "op"), id);
  revalidatePath("/admin/pazar");
  return { ok: "İşlendi." };
}

export async function adminAdjustBalance(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("billing.manage");
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.email, str(fd, "email").toLowerCase()));
  if (!u) return { error: "Kullanıcı bulunamadı." };
  const amount = num(fd, "amount") ?? 0;
  if (!amount) return { error: "Tutar girin." };
  try {
    await adjustBalance(u.id, amount, str(fd, "note") || "Admin düzeltmesi");
  } catch {
    return { error: "İşlem yapılamadı (bakiye yetersiz olabilir)." };
  }
  await audit(me.id, "wallet.adjust", u.id, { amount });
  return { ok: "Bakiye güncellendi." };
}
