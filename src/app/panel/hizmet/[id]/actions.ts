"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { services } from "@/db/schema";
import { dnsExists, subdomainDomain, validSubdomain } from "@/lib/cloudflare";
import { bool, str, type FormState } from "@/lib/form";
import { LOADERS, resolveDownload, searchMods, type Loader, type ModHit } from "@/lib/modrinth";
import { ownedService } from "@/lib/ownership";
import * as ptero from "@/lib/providers/pterodactyl";
import { syncDns } from "@/lib/provisioning";
import { pteroContext } from "@/lib/server-panel";
import { setCancelAtPeriodEnd } from "@/lib/polar";

const safePath = (p: string) => {
  const clean = "/" + p.replace(/\\/g, "/").split("/").filter((x) => x && x !== "..").join("/");
  return clean;
};

export async function powerAction(serviceId: string, signal: "start" | "stop" | "restart" | "kill") {
  const c = await pteroContext(serviceId);
  if (!c) return { error: "Sunucuya erişilemiyor." };
  try {
    await ptero.power(c.cfg, c.identifier, signal);
    return { ok: "Komut gönderildi." };
  } catch {
    return { error: "Komut gönderilemedi." };
  }
}

export async function saveFile(_: FormState, fd: FormData): Promise<FormState> {
  const c = await pteroContext(str(fd, "serviceId"));
  if (!c) return { error: "Sunucuya erişilemiyor." };
  try {
    await ptero.writeFile(c.cfg, c.identifier, safePath(str(fd, "file")), String(fd.get("content") ?? ""));
    return { ok: "Dosya kaydedildi." };
  } catch {
    return { error: "Dosya kaydedilemedi." };
  }
}

export async function deleteFile(_: FormState, fd: FormData): Promise<FormState> {
  const serviceId = str(fd, "serviceId");
  const c = await pteroContext(serviceId);
  if (!c) return { error: "Sunucuya erişilemiyor." };
  const dir = safePath(str(fd, "dir"));
  await ptero.deleteFiles(c.cfg, c.identifier, dir, [str(fd, "name").replace(/[\/\\]/g, "")]);
  revalidatePath(`/panel/hizmet/${serviceId}`);
  return { ok: "Silindi." };
}

export async function getUploadUrl(serviceId: string) {
  const c = await pteroContext(serviceId);
  if (!c) return null;
  return ptero.uploadUrl(c.cfg, c.identifier);
}

export async function backupAction(serviceId: string) {
  const c = await pteroContext(serviceId);
  if (!c) return { error: "Sunucuya erişilemiyor." };
  try {
    await ptero.createBackup(c.cfg, c.identifier);
    revalidatePath(`/panel/hizmet/${serviceId}`);
    return { ok: "Yedek alınıyor." };
  } catch {
    return { error: "Yedek limitine ulaşılmış olabilir." };
  }
}

export async function backupDownload(serviceId: string, uuid: string) {
  const c = await pteroContext(serviceId);
  if (!c) return null;
  return ptero.backupDownloadUrl(c.cfg, c.identifier, uuid);
}

/* ---------- Uyandırma ---------- */

export async function wakeAction(serviceId: string) {
  const c = await pteroContext(serviceId);
  if (!c) return { error: "Sunucuya erişilemiyor." };
  await ptero.power(c.cfg, c.identifier, "start");
  await db.update(services).set({ sleeping: false, lastPlayerSeenAt: new Date() }).where(eq(services.id, serviceId));
  return { ok: "Sunucu uyanıyor, birkaç saniye içinde açılır." };
}

/* ---------- Eklenti / mod kurma (Modrinth) ---------- */

export async function searchModsAction(query: string, loader: string, version: string): Promise<{ hits?: ModHit[]; error?: string }> {
  if (!(loader in LOADERS)) return { error: "Geçersiz yükleyici." };
  try {
    return { hits: await searchMods(query.slice(0, 80), loader as Loader, version.slice(0, 12)) };
  } catch {
    return { error: "Arama yapılamadı." };
  }
}

export async function installModAction(serviceId: string, projectId: string, loader: string, version: string) {
  const c = await pteroContext(serviceId);
  if (!c) return { error: "Sunucuya erişilemiyor." };
  if (!(loader in LOADERS)) return { error: "Geçersiz yükleyici." };
  try {
    const f = await resolveDownload(projectId, loader as Loader, version);
    await ptero.pullFile(c.cfg, c.identifier, f.url, f.dir, f.filename);
    return { ok: `${f.filename} ${f.dir} klasörüne indiriliyor. Sunucuyu yeniden başlatın.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Kurulamadı." };
  }
}

/* ---------- Subdomain ---------- */

export async function setSubdomain(_: FormState, fd: FormData): Promise<FormState> {
  const s = await ownedService(str(fd, "serviceId"));
  if (!s) return { error: "Hizmet bulunamadı." };
  if (!(await subdomainDomain())) return { error: "Subdomain sistemi henüz açık değil." };
  const name = str(fd, "subdomain").toLowerCase();
  const err = validSubdomain(name);
  if (err) return { error: err };
  if (name === s.subdomain) return { ok: "Değişiklik yok." };
  const [taken] = await db.select({ id: services.id }).from(services).where(eq(services.subdomain, name));
  if (taken || (await dnsExists(name).catch(() => true))) return { error: "Bu isim kullanılıyor." };
  await db.update(services).set({ subdomain: name }).where(eq(services.id, s.id));
  await syncDns(s.id);
  revalidatePath(`/panel/hizmet/${s.id}`);
  return { ok: "Bağlantı adresi güncellendi. DNS birkaç dakika içinde yayılır." };
}

/* ---------- Topluluk vitrini ---------- */

export async function saveListing(_: FormState, fd: FormData): Promise<FormState> {
  const s = await ownedService(str(fd, "serviceId"));
  if (!s) return { error: "Hizmet bulunamadı." };
  const title = str(fd, "title").slice(0, 60);
  const description = str(fd, "description").slice(0, 1000);
  const listed = bool(fd, "listed");
  if (listed && (title.length < 3 || description.length < 10)) return { error: "Başlık ve açıklama girin." };
  const tags = str(fd, "tags")
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 6);
  await db
    .update(services)
    .set({ listed, listingTitle: title, listingDescription: description, listingTags: tags, listingAddress: str(fd, "address").slice(0, 100) || null })
    .where(eq(services.id, s.id));
  revalidatePath(`/panel/hizmet/${s.id}`);
  revalidatePath("/sunucular");
  return { ok: listed ? "Sunucunuz vitrinde." : "Vitrin kaydı kapatıldı." };
}

/** Hizmeti dönem sonunda iptal et / iptali geri al. */
export async function toggleCancel(_: FormState, fd: FormData): Promise<FormState> {
  const service = await ownedService(str(fd, "serviceId"));
  if (!service || !service.billingCycle || service.billingCycle === "trial") return { error: "Bu hizmet iptal edilemez." };
  const cancel = str(fd, "cancel") === "1";
  if (service.polarSubscriptionId) {
    try {
      await setCancelAtPeriodEnd(service.polarSubscriptionId, cancel);
    } catch (e) {
      console.error("[cancel]", e);
      return { error: "Ödeme sağlayıcısına ulaşılamadı. Biraz sonra tekrar dene ya da destek talebi aç." };
    }
  }
  await db.update(services).set({ cancelRequestedAt: cancel ? new Date() : null }).where(eq(services.id, service.id));
  revalidatePath(`/panel/hizmet/${service.id}`);
  return { ok: cancel ? "İptal talebin alındı. Hizmet dönem sonuna kadar çalışmaya devam eder." : "İptal geri alındı, hizmetin yenilenmeye devam edecek." };
}
