import { recordCardPurchase } from "./wallet";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { coupons, invoices, products, services, users, walletTransactions } from "@/db/schema";
import { addMonths, CYCLES, type Cycle } from "./currency";
import { audit, notifyDiscord } from "./notify";
import type { PolarOrder, PolarSubscription } from "./polar";
import { enqueue } from "./queue";

export async function nextInvoiceNumber() {
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(invoices);
  const year = new Date().getUTCFullYear();
  return `HN-${year}-${String(Number(n) + 1).padStart(5, "0")}`;
}

/** order.paid: ilk ödeme veya abonelik yenilemesi. Aynı sipariş iki kez gelirse yok sayılır. */
export async function handleOrderPaid(order: PolarOrder) {
  const [dup] = await db.select({ id: invoices.id }).from(invoices).where(eq(invoices.polarOrderId, order.id));
  if (dup) return "duplicate";

  // 0) Bakiye yükleme
  if (order.metadata?.topupUsd && order.metadata?.userId) {
    const amount = Number(order.metadata.topupUsd);
    const userId = String(order.metadata.userId);
    if (!(amount > 0)) return "ignored";
    const inserted = await db
      .insert(walletTransactions)
      .values({ userId, amountUsd: amount.toFixed(2), kind: "topup", ref: order.id, note: "Polar bakiye yükleme" })
      .onConflictDoNothing()
      .returning();
    if (inserted.length) {
      await db.update(users).set({ balanceUsd: sql`${users.balanceUsd} + ${amount.toFixed(2)}` }).where(eq(users.id, userId));
      await audit(userId, "wallet.topup", order.id, { amount });
    }
    return "topup";
  }

  // 0b) Pazar yeri ürünü kartla satın alındı
  if (order.metadata?.marketItemId && order.metadata?.buyerId) {
    const r = await recordCardPurchase(
      String(order.metadata.buyerId),
      String(order.metadata.marketItemId),
      (order.total_amount ?? 0) / 100,
      order.id,
    );
    await audit(String(order.metadata.buyerId), "market.cardPurchase", String(order.metadata.marketItemId), { order: order.id, r });
    return "market-" + r;
  }

  const invoiceId = order.metadata?.invoiceId ? String(order.metadata.invoiceId) : null;
  const [invoice] = invoiceId ? await db.select().from(invoices).where(eq(invoices.id, invoiceId)) : [];

  // 1) İlk ödeme: siparişte oluşturduğumuz fatura
  if (invoice && invoice.status === "unpaid") {
    await db
      .update(invoices)
      .set({ status: "paid", paidAt: new Date(), polarOrderId: order.id })
      .where(eq(invoices.id, invoice.id));
    if (invoice.couponId) {
      await db.update(coupons).set({ usedCount: sql`${coupons.usedCount} + 1` }).where(eq(coupons.id, invoice.couponId));
    }
    if (invoice.serviceId) {
      const [svc] = await db.select().from(services).where(eq(services.id, invoice.serviceId));
      const months = CYCLES[(svc?.billingCycle ?? "monthly") as Cycle]?.months ?? 1;
      await db
        .update(services)
        .set({ nextDueAt: addMonths(new Date(), months), polarSubscriptionId: order.subscription_id ?? svc?.polarSubscriptionId })
        .where(eq(services.id, invoice.serviceId));
      await enqueue("provision", { serviceId: invoice.serviceId });
    }
    await audit(invoice.userId, "invoice.paid", invoice.id, { polarOrderId: order.id });
    await notifyDiscord(`💰 Yeni ödeme: ${invoice.number} ($${invoice.amountUsd})`);
    return "initial";
  }

  // 2) Yenileme: abonelik üzerinden hizmeti bul, vadeyi uzat
  if (order.subscription_id) {
    const [svc] = await db.select().from(services).where(eq(services.polarSubscriptionId, order.subscription_id));
    if (!svc) return "unknown-subscription";
    const months = CYCLES[(svc.billingCycle ?? "monthly") as Cycle]?.months ?? 1;
    const base = svc.nextDueAt && svc.nextDueAt > new Date() ? svc.nextDueAt : new Date();
    await db.insert(invoices).values({
      number: await nextInvoiceNumber(),
      userId: svc.userId,
      serviceId: svc.id,
      status: "paid",
      amountUsd: ((order.total_amount ?? 0) / 100).toFixed(2),
      polarOrderId: order.id,
      dueAt: base,
      paidAt: new Date(),
    });
    await db
      .update(services)
      .set({ nextDueAt: addMonths(base, months), reminderSentAt: null })
      .where(eq(services.id, svc.id));
    if (svc.status === "suspended") await enqueue("unsuspend", { serviceId: svc.id });
    return "renewal";
  }
  return "ignored";
}

/** subscription.* olayları: abonelik ID'sini hizmete bağlar. İptal/iptal edilmiş aboneliklerde vade dolunca tarama askıya alır. */
export async function handleSubscription(sub: PolarSubscription) {
  const serviceId = sub.metadata?.serviceId ? String(sub.metadata.serviceId) : null;
  if (serviceId) {
    const cancelled = sub.cancel_at_period_end === true || sub.status === "canceled";
    const [cur] = await db.select({ c: services.cancelRequestedAt }).from(services).where(eq(services.id, serviceId));
    await db
      .update(services)
      .set({ polarSubscriptionId: sub.id, cancelRequestedAt: cancelled ? (cur?.c ?? new Date()) : null })
      .where(eq(services.id, serviceId));
  }
}

export async function productPrice(productId: string, cycle: Cycle) {
  const [p] = await db.select().from(products).where(eq(products.id, productId));
  return p?.pricesUsd?.[cycle];
}
