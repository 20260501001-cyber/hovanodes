// Minecraft Java sürümleri: Mojang'ın resmi sürüm listesinden (sadece "release"), 6 saat önbellekli.
// Ağ yoksa yedek liste kullanılır.

const MANIFEST = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const FALLBACK = ["1.21.4", "1.21.3", "1.21.1", "1.21", "1.20.6", "1.20.4", "1.20.1", "1.19.4", "1.19.2", "1.18.2", "1.17.1", "1.16.5", "1.12.2", "1.8.9"];

let cache: { at: number; list: string[] } | null = null;

export async function javaVersions(limit = 40): Promise<string[]> {
  if (cache && Date.now() - cache.at < 6 * 3600_000) return cache.list.slice(0, limit);
  try {
    const res = await fetch(MANIFEST, { signal: AbortSignal.timeout(5000), next: { revalidate: 21600 } });
    const data = (await res.json()) as { versions: { id: string; type: string }[] };
    const list = data.versions.filter((v) => v.type === "release").map((v) => v.id);
    if (list.length) {
      cache = { at: Date.now(), list };
      return list.slice(0, limit);
    }
  } catch {
    // ağ yok: yedek liste
  }
  return FALLBACK.slice(0, limit);
}

/** "latest" ya da 1.20 / 1.20.4 biçimi. */
export const validVersion = (v: string) => v === "latest" || /^1\.\d{1,2}(\.\d{1,2})?$/.test(v);

/** Egg değişkenleri içinden oyun sürümünü tutanı tahmin eder. */
export function guessVersionVariable(vars: string[]): string | null {
  for (const k of ["MINECRAFT_VERSION", "MC_VERSION", "VANILLA_VERSION", "BEDROCK_VERSION", "VERSION", "GAME_VERSION"]) if (vars.includes(k)) return k;
  return vars.find((v) => /VERSION/.test(v) && !/BUILD|LOADER|FORGE|FABRIC|JAVA/.test(v)) ?? null;
}
