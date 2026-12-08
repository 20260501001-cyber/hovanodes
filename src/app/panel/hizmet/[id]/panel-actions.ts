"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { services } from "@/db/schema";
import { bool, num, str, type FormState } from "@/lib/form";
import { audit } from "@/lib/notify";
import * as ptero from "@/lib/providers/pterodactyl";
import { pteroContext } from "@/lib/server-panel";
import { ensureEula } from "@/lib/eula";
import { PERMISSION_SETS } from "@/lib/server-perms";

type Ctx = NonNullable<Awaited<ReturnType<typeof pteroContext>>>;

const safePath = (p: string) => "/" + p.replace(/\\/g, "/").split("/").filter((x) => x && x !== "..").join("/");
const safeName = (n: string) => n.replace(/[\/\\]/g, "").replace(/^\.+$/, "").slice(0, 120);

/** Pterodactyl hata gövdesinden okunur bir mesaj çıkarır. */
function pteroMessage(e: unknown, fallback: string) {
  if (e instanceof ptero.PteroError) {
    try {
      const j = JSON.parse(e.body) as { errors?: { detail?: string; code?: string }[] };
      const d = j.errors?.[0]?.detail;
      if (d) return `${fallback} (${d})`;
    } catch {}
    if (e.status === 409) return `${fallback} Sunucu şu an meşgul (kurulum ya da başka bir işlem sürüyor).`;
    if (e.status === 400 || e.status === 422) return `${fallback} Paket limitine ulaşmış olabilirsin.`;
  }
  return fallback;
}

async function run(fd: FormData, fn: (c: Ctx) => Promise<unknown>, ok: string, fail: string): Promise<FormState> {
  const c = await pteroContext(str(fd, "serviceId"));
  if (!c) return { error: "Sunucuya erişilemiyor." };
  try {
    await fn(c);
    revalidatePath(`/panel/hizmet/${c.service.id}`);
    return { ok };
  } catch (e) {
    console.error("[panel]", e);
    return { error: pteroMessage(e, fail) };
  }
}

/* ---------- EULA ---------- */

export async function acceptEula(_: FormState, fd: FormData): Promise<FormState> {
  const c = await pteroContext(str(fd, "serviceId"));
  if (!c) return { error: "Sunucuya erişilemiyor." };
  if (!bool(fd, "agree")) return { error: "Devam etmek için Minecraft EULA'yı kabul etmelisin." };
  await db.update(services).set({ eulaAcceptedAt: new Date() }).where(eq(services.id, c.service.id));
  await audit(c.service.userId, "server.eula", c.service.id);
  try {
    await ensureEula(c.cfg, c.identifier, true);
    if (bool(fd, "start")) await ptero.power(c.cfg, c.identifier, "start");
  } catch (e) {
    console.error("[eula]", e);
    revalidatePath(`/panel/hizmet/${c.service.id}`);
    return { ok: "EULA kabul edildi. Sunucu kurulumu bitince eula.txt otomatik yazılacak." };
  }
  revalidatePath(`/panel/hizmet/${c.service.id}`);
  return { ok: bool(fd, "start") ? "EULA kabul edildi, sunucu başlatılıyor." : "EULA kabul edildi." };
}

/* ---------- Dosyalar ---------- */

export const newFolder = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.createFolder(c.cfg, c.identifier, safePath(str(fd, "dir")), safeName(str(fd, "name"))), "Klasör oluşturuldu.", "Klasör oluşturulamadı.");

export async function newFile(_: FormState, fd: FormData): Promise<FormState> {
  const name = safeName(str(fd, "name"));
  if (!name) return { error: "Dosya adı gir." };
  const dir = safePath(str(fd, "dir"));
  return run(fd, (c) => ptero.writeFile(c.cfg, c.identifier, (dir === "/" ? "" : dir) + "/" + name, ""), "Dosya oluşturuldu.", "Dosya oluşturulamadı.");
}

export async function renameEntry(_: FormState, fd: FormData): Promise<FormState> {
  const to = safeName(str(fd, "to"));
  if (!to) return { error: "Yeni ad gir." };
  return run(fd, (c) => ptero.renameFile(c.cfg, c.identifier, safePath(str(fd, "dir")), safeName(str(fd, "from")), to), "Yeniden adlandırıldı.", "Yeniden adlandırılamadı.");
}

export const compressEntry = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.compressFiles(c.cfg, c.identifier, safePath(str(fd, "dir")), [safeName(str(fd, "name"))]), "Arşiv oluşturuldu.", "Arşivlenemedi.");

export const decompressEntry = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.decompressFile(c.cfg, c.identifier, safePath(str(fd, "dir")), safeName(str(fd, "name"))), "Arşiv açıldı.", "Arşiv açılamadı.");

export async function fileDownload(serviceId: string, file: string) {
  const c = await pteroContext(serviceId);
  if (!c) return null;
  return ptero.fileDownloadUrl(c.cfg, c.identifier, safePath(file)).catch(() => null);
}

/* ---------- Veritabanları ---------- */

export async function addDatabase(_: FormState, fd: FormData): Promise<FormState> {
  const name = str(fd, "database").replace(/[^a-zA-Z0-9_]/g, "").slice(0, 48);
  if (!name) return { error: "Veritabanı adı gir (harf, rakam, alt çizgi)." };
  const remote = str(fd, "remote") || "%";
  return run(fd, (c) => ptero.createDatabase(c.cfg, c.identifier, name, remote), "Veritabanı oluşturuldu.", "Veritabanı oluşturulamadı.");
}
export const rotateDbPassword = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.rotateDatabasePassword(c.cfg, c.identifier, str(fd, "db")), "Şifre yenilendi.", "Şifre yenilenemedi.");
export const removeDatabase = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.deleteDatabase(c.cfg, c.identifier, str(fd, "db")), "Veritabanı silindi.", "Veritabanı silinemedi.");

/* ---------- Zamanlanmış görevler ---------- */

const cronField = (v: string) => (/^[0-9*,\/-]{1,40}$/.test(v) ? v : "*");
function scheduleInput(fd: FormData): ptero.ScheduleInput {
  return {
    name: str(fd, "name").slice(0, 60) || "Görev",
    minute: cronField(str(fd, "minute") || "*"),
    hour: cronField(str(fd, "hour") || "*"),
    day_of_month: cronField(str(fd, "day_of_month") || "*"),
    month: cronField(str(fd, "month") || "*"),
    day_of_week: cronField(str(fd, "day_of_week") || "*"),
    is_active: bool(fd, "is_active"),
    only_when_online: bool(fd, "only_when_online"),
  };
}
export const addSchedule = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.createSchedule(c.cfg, c.identifier, scheduleInput(fd)), "Zamanlanmış görev oluşturuldu. Şimdi içine adım ekle.", "Görev oluşturulamadı.");
export const editSchedule = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.updateSchedule(c.cfg, c.identifier, num(fd, "scheduleId") ?? 0, scheduleInput(fd)), "Kaydedildi.", "Kaydedilemedi.");
export const removeSchedule = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.deleteSchedule(c.cfg, c.identifier, num(fd, "scheduleId") ?? 0), "Görev silindi.", "Görev silinemedi.");
export const executeSchedule = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.runSchedule(c.cfg, c.identifier, num(fd, "scheduleId") ?? 0), "Görev çalıştırıldı.", "Görev çalıştırılamadı.");

export async function addTask(_: FormState, fd: FormData): Promise<FormState> {
  const action = str(fd, "action");
  if (!["command", "power", "backup"].includes(action)) return { error: "Geçersiz adım." };
  let payload = str(fd, "payload").slice(0, 500);
  if (action === "power") payload = str(fd, "power");
  if (action === "command" && !payload) return { error: "Çalıştırılacak komutu yaz." };
  return run(
    fd,
    (c) =>
      ptero.createTask(c.cfg, c.identifier, num(fd, "scheduleId") ?? 0, {
        action,
        payload,
        time_offset: Math.min(900, Math.max(0, num(fd, "time_offset") ?? 0)),
        continue_on_failure: bool(fd, "continue_on_failure"),
      }),
    "Adım eklendi.",
    "Adım eklenemedi.",
  );
}
export const removeTask = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.deleteTask(c.cfg, c.identifier, num(fd, "scheduleId") ?? 0, num(fd, "taskId") ?? 0), "Adım silindi.", "Adım silinemedi.");

/* ---------- Alt kullanıcılar ---------- */


export async function addSubuser(_: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, "email").toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Geçerli bir e-posta gir." };
  const perms = PERMISSION_SETS[str(fd, "set")] ?? PERMISSION_SETS.console;
  return run(fd, (c) => ptero.createSubuser(c.cfg, c.identifier, email, perms), "Kullanıcı eklendi. Panel giriş bilgileri e-postasına gönderildi.", "Kullanıcı eklenemedi.");
}
export async function editSubuser(_: FormState, fd: FormData): Promise<FormState> {
  const perms = PERMISSION_SETS[str(fd, "set")] ?? PERMISSION_SETS.console;
  return run(fd, (c) => ptero.updateSubuser(c.cfg, c.identifier, str(fd, "uuid"), perms), "Yetkiler güncellendi.", "Yetkiler güncellenemedi.");
}
export const removeSubuser = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.deleteSubuser(c.cfg, c.identifier, str(fd, "uuid")), "Kullanıcı kaldırıldı.", "Kullanıcı kaldırılamadı.");

/* ---------- Yedekler ---------- */

export const removeBackup = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.deleteBackup(c.cfg, c.identifier, str(fd, "uuid")), "Yedek silindi.", "Yedek silinemedi (kilitli olabilir).");
export const restoreBackupAction = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.restoreBackup(c.cfg, c.identifier, str(fd, "uuid"), bool(fd, "truncate")), "Geri yükleme başladı. Bitene kadar sunucu kapalı kalır.", "Geri yüklenemedi.");
export const lockBackup = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.toggleBackupLock(c.cfg, c.identifier, str(fd, "uuid")), "Kilit durumu değişti.", "Değiştirilemedi.");

/* ---------- Ağ ---------- */

export const newAllocation = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.addAllocation(c.cfg, c.identifier), "Yeni port eklendi.", "Port eklenemedi.");
export const noteAllocation = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.setAllocationNote(c.cfg, c.identifier, num(fd, "allocationId") ?? 0, str(fd, "notes").slice(0, 255)), "Not kaydedildi.", "Kaydedilemedi.");
export const primaryAllocation = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.setPrimaryAllocation(c.cfg, c.identifier, num(fd, "allocationId") ?? 0), "Ana port değişti. Sunucuyu yeniden başlat.", "Değiştirilemedi.");
export const removeAllocation = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.deleteAllocation(c.cfg, c.identifier, num(fd, "allocationId") ?? 0), "Port kaldırıldı.", "Port kaldırılamadı.");

/* ---------- Ayarlar ---------- */

export async function renameAction(_: FormState, fd: FormData): Promise<FormState> {
  const name = str(fd, "name").slice(0, 60);
  if (!name) return { error: "Sunucu adı boş olamaz." };
  return run(fd, (c) => ptero.renameServer(c.cfg, c.identifier, name, str(fd, "description").slice(0, 500)), "Sunucu adı güncellendi.", "Güncellenemedi.");
}
export const reinstallAction = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.reinstallFromClient(c.cfg, c.identifier), "Yeniden kurulum başladı. Birkaç dakika sürer.", "Yeniden kurulum başlatılamadı.");
export const dockerImageAction = async (_: FormState, fd: FormData) =>
  run(fd, (c) => ptero.setDockerImage(c.cfg, c.identifier, str(fd, "image")), "Java/Docker sürümü değişti. Sunucuyu yeniden başlat.", "Değiştirilemedi.");
