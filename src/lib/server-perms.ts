// Alt kullanıcı yetki setleri (Pterodactyl izin anahtarları).

export const PERMISSION_SETS: Record<string, string[]> = {
  full: [
    "control.console", "control.start", "control.stop", "control.restart",
    "user.create", "user.read", "user.update", "user.delete",
    "file.create", "file.read", "file.read-content", "file.update", "file.delete", "file.archive", "file.sftp",
    "backup.create", "backup.read", "backup.delete", "backup.download", "backup.restore",
    "allocation.read", "allocation.create", "allocation.update", "allocation.delete",
    "startup.read", "startup.update", "startup.docker-image",
    "database.create", "database.read", "database.update", "database.delete", "database.view_password",
    "schedule.create", "schedule.read", "schedule.update", "schedule.delete",
    "settings.rename", "settings.reinstall", "activity.read",
  ],
  operator: ["control.console", "control.start", "control.stop", "control.restart", "file.read", "file.read-content", "file.update", "file.create", "backup.read", "schedule.read", "activity.read"],
  console: ["control.console", "control.start", "control.stop", "control.restart"],
  files: ["file.create", "file.read", "file.read-content", "file.update", "file.delete", "file.archive", "file.sftp"],
};

export const PERMISSION_LABELS: Record<string, string> = {
  full: "Tam yetki",
  operator: "Yönetici (konsol, dosya düzenleme)",
  console: "Sadece konsol ve güç",
  files: "Sadece dosyalar",
};

/** Mevcut izinlerden en yakın seti bulur. */
export function permissionSetOf(perms: string[]) {
  const has = new Set(perms);
  for (const k of ["full", "operator", "files", "console"]) if (PERMISSION_SETS[k].every((p) => has.has(p)) && PERMISSION_SETS[k].length >= perms.filter((p) => p !== "websocket.connect").length) return k;
  return "console";
}
