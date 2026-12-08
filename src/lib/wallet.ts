import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { marketItems, marketPurchases, users, walletTransactions, withdrawals } from "@/db/schema";
import { encrypt } from "./crypto";
import { getNumber } from "./settings";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const money = (n: number) => n.toFixed(2);

/** Bakiyeden düşer; yetersizse false döner (atomik). */
async function debit(tx: Tx, userId: string, amount: number, kind: string, note: string, ref?: string) {
  const r = await tx
    .update(users)
    .set({ balanceUsd: sql`${users.balanceUsd} - ${money(amount)}` })
    .where(and(eq(users.id, userId), gte(users.balanceUsd, money(amount))))
    .returning({ id: users.id });
  if (!r.length) return false;
  await tx.insert(walletTransactions).values({ userId, amountUsd: money(-amount), kind, note, ref });
  return true;
}

async function credit(tx: Tx, userId: string, amount: number, kind: string, note: string, ref?: string) {
  await tx.update(users).set({ balanceUsd: sql`${users.balanceUsd} + ${money(amount)}` }).where(eq(users.id, userId));
  await tx.insert(walletTransactions).values({ userId, amountUsd: money(amount), kind, note, ref });
}

/** Komisyon hesabı: satıcıya giden tutar ve platform payı (kuruş hassasiyetinde). */
export function splitCommission(price: number, percent: number) {
  const commission = Math.round(price * percent) / 100;
  return { commission, seller: Math.round((price - commission) * 100) / 100 };
}

export async function buyMarketItem(buyerId: string, itemId: string): Promise<{ ok: true } | { error: string }> {
  const percent = await getNumber("market.commissionPercent");
  return db.transaction(async (tx) => {
    const [item] = await tx.select().from(marketItems).where(and(eq(marketItems.id, itemId), eq(marketItems.status, "approved")));
    if (!item) return { error: "Ürün bulunamadı." };
    if (item.sellerId === buyerId) return { error: "Kendi ürününü satın alamazsın." };
    const [owned] = await tx
      .select({ id: marketPurchases.id })
      .from(marketPurchases)
      .where(and(eq(marketPurchases.itemId, itemId), eq(marketPurchases.buyerId, buyerId)));
    if (owned) return { error: "Bu ürüne zaten sahipsin." };
    const price = Number(item.priceUsd);
    const { commission, seller } = splitCommission(price, percent);
    if (price > 0 && !(await debit(tx, buyerId, price, "purchase", `Pazar: ${item.title}`))) return { error: "Bakiyen yetersiz." };
    if (seller > 0) await credit(tx, item.sellerId, seller, "sale", `Satış: ${item.title}`);
    await tx.insert(marketPurchases).values({ itemId, buyerId, priceUsd: money(price), commissionUsd: money(commission) });
    await tx.update(marketItems).set({ sales: sql`${marketItems.sales} + 1` }).where(eq(marketItems.id, itemId));
    return { ok: true as const };
  });
}

export async function requestWithdrawal(userId: string, amount: number, details: string): Promise<{ ok: true } | { error: string }> {
  const min = await getNumber("market.minWithdrawUsd");
  if (!(amount >= min)) return { error: `En az ${min} USD çekebilirsin.` };
  if (details.length < 10) return { error: "IBAN ve ad soyad bilgisini girin." };
  return db.transaction(async (tx) => {
    const [pending] = await tx
      .select({ id: withdrawals.id })
      .from(withdrawals)
      .where(and(eq(withdrawals.userId, userId), eq(withdrawals.status, "pending")));
    if (pending) return { error: "Bekleyen bir talebin var." };
    if (!(await debit(tx, userId, amount, "withdraw", "Para çekme talebi"))) return { error: "Bakiyen yetersiz." };
    await tx.insert(withdrawals).values({ userId, amountUsd: money(amount), details: encrypt(details) });
    return { ok: true as const };
  });
}

export async function rejectWithdrawal(id: string, note: string) {
  return db.transaction(async (tx) => {
    const [w] = await tx.select().from(withdrawals).where(and(eq(withdrawals.id, id), eq(withdrawals.status, "pending")));
    if (!w) return;
    await tx.update(withdrawals).set({ status: "rejected", adminNote: note, processedAt: new Date() }).where(eq(withdrawals.id, id));
    await credit(tx, w.userId, Number(w.amountUsd), "refund", "Para çekme reddedildi, iade");
  });
}

export async function adjustBalance(userId: string, amount: number, note: string) {
  await db.transaction(async (tx) => {
    if (amount >= 0) await credit(tx, userId, amount, "admin", note);
    else if (!(await debit(tx, userId, -amount, "admin", note))) throw new Error("Bakiye yetersiz");
  });
}

/** Kartla (Polar) ödenen pazar yeri satışı: alıcıya ürünü verir, satıcıya komisyon düşülmüş tutarı yazar. Aynı sipariş iki kez işlenmez. */
export async function recordCardPurchase(buyerId: string, itemId: string, paidUsd: number, orderId: string): Promise<"ok" | "duplicate" | "missing"> {
  const percent = await getNumber("market.commissionPercent");
  return db.transaction(async (tx) => {
    const [item] = await tx.select().from(marketItems).where(eq(marketItems.id, itemId));
    if (!item) return "missing";
    const inserted = await tx
      .insert(marketPurchases)
      .values({ itemId, buyerId, priceUsd: money(paidUsd), commissionUsd: money(splitCommission(paidUsd, percent).commission) })
      .onConflictDoNothing()
      .returning({ id: marketPurchases.id });
    if (!inserted.length) return "duplicate";
    const { seller } = splitCommission(paidUsd, percent);
    if (seller > 0) await credit(tx, item.sellerId, seller, "sale", `Satış (kart): ${item.title}`, orderId);
    await tx.update(marketItems).set({ sales: sql`${marketItems.sales} + 1` }).where(eq(marketItems.id, itemId));
    return "ok";
  });
}
