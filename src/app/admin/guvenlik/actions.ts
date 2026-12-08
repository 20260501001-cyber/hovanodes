"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { abuseEvents } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { str, type FormState } from "@/lib/form";
import { audit } from "@/lib/notify";
import { enqueue } from "@/lib/queue";

export async function resolveAbuse(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("services.manage");
  const id = str(fd, "id");
  const [ev] = await db.select().from(abuseEvents).where(eq(abuseEvents.id, id));
  if (!ev) return { error: "Kayıt bulunamadı." };
  await db.update(abuseEvents).set({ resolvedAt: new Date() }).where(eq(abuseEvents.id, id));
  if (str(fd, "unsuspend") === "1") await enqueue("unsuspend", { serviceId: ev.serviceId, actorId: me.id });
  await audit(me.id, "abuse.resolve", ev.serviceId, { unsuspend: str(fd, "unsuspend") === "1" });
  revalidatePath("/admin/guvenlik");
  return { ok: "Kapatıldı." };
}

export async function scanNow(_: FormState, fd: FormData): Promise<FormState> {
  await requirePermission("services.manage");
  const serviceId = str(fd, "serviceId") || undefined;
  await enqueue("abuse-scan", serviceId ? { serviceId } : {});
  await enqueue("abuse-sweep");
  return { ok: "Tarama kuyruğa eklendi, sonuçlar birkaç dakika içinde burada görünür." };
}
