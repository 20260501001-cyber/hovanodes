"use server";

import { revalidatePath } from "next/cache";
import { str, type FormState } from "@/lib/form";
import * as ptero from "@/lib/providers/pterodactyl";
import { pteroContext } from "@/lib/server-panel";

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
