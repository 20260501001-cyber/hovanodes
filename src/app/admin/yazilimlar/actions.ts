"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { serverSoftware, services } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { bool, num, str, type FormState } from "@/lib/form";
import { audit } from "@/lib/notify";
import * as ptero from "@/lib/providers/pterodactyl";
import { firstPtero } from "@/lib/server-panel";
import { guessVersionVariable } from "@/lib/mc-versions";
import { FAMILIES, guessFamily, parseEnv } from "@/lib/software";

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "yazilim";

export async function saveSoftware(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("products.manage");
  const id = str(fd, "id");
  const name = str(fd, "name").slice(0, 60);
  const nestId = num(fd, "nestId");
  const eggId = num(fd, "eggId");
  if (!name) return { error: "Yazılım adı gerekli." };
  if (!eggId || eggId < 1) return { error: "Egg ID pozitif bir sayı olmalı." };
  const family = str(fd, "family");
  const values = {
    name,
    slug: slugify(str(fd, "slug") || name),
    category: (str(fd, "category") === "discord_bot" ? "discord_bot" : "minecraft") as "minecraft" | "discord_bot",
    family: family in FAMILIES ? family : "other",
    description: str(fd, "description").slice(0, 160) || null,
    nestId: nestId && nestId > 0 ? nestId : 0,
    eggId,
    dockerImage: str(fd, "dockerImage") || null,
    startup: str(fd, "startup") || null,
    environment: parseEnv(String(fd.get("environment") ?? "")),
    versionVariable: str(fd, "versionVariable").replace(/[^A-Za-z0-9_]/g, "") || null,
    enabled: bool(fd, "enabled"),
    sortOrder: num(fd, "sortOrder") ?? 0,
  };
  // Egg gerçekten var mı? Bağlantı varsa kontrol et, yoksa kaydetmeye izin ver.
  const cfg = await firstPtero();
  if (cfg) {
    try {
      if ((await ptero.apiVersion(cfg)) === 1 && !values.nestId) return { error: "Pterodactyl 1.x kullanıyorsun; Nest ID de gerekli." };
      const egg = await ptero.getEgg(cfg, values.nestId, eggId);
      const known = new Set(egg.variables.map((v) => v.env_variable));
      if (values.versionVariable === "AUTO") values.versionVariable = guessVersionVariable([...known]);
      if (values.versionVariable && !known.has(values.versionVariable)) return { error: `Sürüm değişkeni ${values.versionVariable} bu egg'de yok.` };
      const unknown = Object.keys(values.environment).filter((k) => !known.has(k));
      if (unknown.length) return { error: `Bu egg'de olmayan değişken: ${unknown.join(", ")}. Egg değişkenleri: ${[...known].join(", ") || "yok"}` };
    } catch (e) {
      if (e instanceof ptero.PteroError && e.status === 404) return { error: `Pterodactyl'de egg ${eggId} bulunamadı${values.nestId ? ` (nest ${values.nestId})` : ""}.` };
    }
  }
  if (values.versionVariable === "AUTO") values.versionVariable = null;
  try {
    if (id) await db.update(serverSoftware).set(values).where(eq(serverSoftware.id, id));
    else await db.insert(serverSoftware).values(values);
  } catch {
    return { error: "Bu kısa ad başka bir yazılımda kullanılıyor." };
  }
  await audit(me.id, id ? "software.update" : "software.create", values.slug);
  revalidatePath("/admin/yazilimlar");
  return { ok: "Kaydedildi." };
}

export async function deleteSoftware(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("products.manage");
  const id = str(fd, "id");
  const [used] = await db
    .select({ id: services.id })
    .from(services)
    .where(and(eq(services.softwareId, id), inArray(services.status, ["pending", "provisioning", "active", "suspended"])));
  if (used) return { error: "Bu yazılımla çalışan sunucular var. Silmek yerine kapalı yap, yeni siparişlerde görünmez." };
  await db.delete(serverSoftware).where(eq(serverSoftware.id, id));
  await audit(me.id, "software.delete", id);
  revalidatePath("/admin/yazilimlar");
  return { ok: "Silindi." };
}

/** Pterodactyl'deki bir egg'i tek tıkla yazılım listesine ekler. */
export async function importEgg(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requirePermission("products.manage");
  const nestId = num(fd, "nestId") ?? 0;
  const eggId = num(fd, "eggId") ?? 0;
  const name = str(fd, "name").slice(0, 60) || `Egg ${eggId}`;
  const [exists] = await db
    .select({ id: serverSoftware.id })
    .from(serverSoftware)
    .where(eq(serverSoftware.eggId, eggId));
  if (exists) return { error: "Bu egg zaten listede." };
  let slug = slugify(name);
  const [taken] = await db.select({ id: serverSoftware.id }).from(serverSoftware).where(eq(serverSoftware.slug, slug));
  if (taken) slug = `${slug}-${eggId}`;
  // Sürüm değişkenini egg'den tahmin et (MINECRAFT_VERSION, MC_VERSION ...)
  let versionVariable: string | null = null;
  const cfg = await firstPtero();
  if (cfg) {
    const egg = await ptero.getEgg(cfg, nestId, eggId).catch(() => null);
    if (egg) versionVariable = guessVersionVariable(egg.variables.map((v) => v.env_variable));
  }
  await db.insert(serverSoftware).values({
    versionVariable,
    name,
    slug,
    nestId,
    eggId,
    family: guessFamily(name),
    category: str(fd, "category") === "discord_bot" ? "discord_bot" : "minecraft",
    sortOrder: eggId,
  });
  await audit(me.id, "software.import", `${nestId}:${eggId}`);
  revalidatePath("/admin/yazilimlar");
  return { ok: `${name} eklendi.` };
}
