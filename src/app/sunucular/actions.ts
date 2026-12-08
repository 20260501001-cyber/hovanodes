"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { serverVotes, services } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

export async function voteServer(serviceId: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "Oy vermek için giriş yap." };
  const day = new Date().toISOString().slice(0, 10);
  const inserted = await db.insert(serverVotes).values({ serviceId, userId: user.id, day }).onConflictDoNothing().returning();
  if (!inserted.length) return { error: "Bugün bu sunucuya zaten oy verdin." };
  await db.update(services).set({ listingVotes: sql`${services.listingVotes} + 1` }).where(eq(services.id, serviceId));
  revalidatePath(`/sunucular/${serviceId}`);
  return { ok: "Oyun kaydedildi, teşekkürler!" };
}
