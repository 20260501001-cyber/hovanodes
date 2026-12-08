import * as ptero from "./providers/pterodactyl";

import { EULA_URL } from "./eula-url";
export { EULA_URL };

/** eula.txt dosyasında eula=true var mı? Dosya yoksa false. */
export async function eulaAccepted(cfg: ptero.PteroConfig, identifier: string) {
  const text = await ptero.readFile(cfg, identifier, "/eula.txt").catch(() => "");
  return /^\s*eula\s*=\s*true\s*$/im.test(text);
}

/** Müşteri kabul ettiyse eula.txt'yi yazar. Kurulum sürüyorsa Pterodactyl 409 döner ve hata fırlatılır. */
export async function ensureEula(cfg: ptero.PteroConfig, identifier: string, accepted: boolean) {
  if (!accepted) return false;
  if (await eulaAccepted(cfg, identifier)) return true;
  const stamp = new Date().toUTCString();
  await ptero.writeFile(cfg, identifier, "/eula.txt", `# Hova Nodes panelinden kabul edildi: ${stamp}\n# ${EULA_URL}\neula=true\n`);
  return true;
}
