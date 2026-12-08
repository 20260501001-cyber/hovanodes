// Modrinth API: eklenti/mod arama ve indirme bağlantısı bulma (anahtar gerektirmez).
const API = "https://api.modrinth.com/v2";
const UA = { "User-Agent": "HovaNodes/1.0 (hosting panel)" };

export type ModHit = {
  project_id: string;
  slug: string;
  title: string;
  description: string;
  downloads: number;
  icon_url: string | null;
  project_type: string;
  categories: string[];
};

export const LOADERS = {
  paper: { label: "Paper / Spigot / Purpur", type: "plugin", dir: "/plugins" },
  fabric: { label: "Fabric", type: "mod", dir: "/mods" },
  forge: { label: "Forge", type: "mod", dir: "/mods" },
  neoforge: { label: "NeoForge", type: "mod", dir: "/mods" },
} as const;
export type Loader = keyof typeof LOADERS;

export async function searchMods(query: string, loader: Loader, version: string): Promise<ModHit[]> {
  const facets: string[][] = [[`project_type:${LOADERS[loader].type}`], [`categories:${loader}`]];
  if (version) facets.push([`versions:${version}`]);
  const url = `${API}/search?limit=20&index=relevance&query=${encodeURIComponent(query)}&facets=${encodeURIComponent(JSON.stringify(facets))}`;
  const res = await fetch(url, { headers: UA, next: { revalidate: 300 } });
  if (!res.ok) throw new Error("Modrinth arama hatası");
  return ((await res.json()) as { hits: ModHit[] }).hits;
}

/** Projenin bu yükleyici ve sürüm için en güncel dosyasını bulur. */
export async function resolveDownload(projectId: string, loader: Loader, version: string) {
  if (!/^[A-Za-z0-9]{4,20}$/.test(projectId)) throw new Error("Geçersiz proje");
  const params = new URLSearchParams({ loaders: JSON.stringify(loader === "paper" ? ["paper", "spigot", "bukkit", "purpur"] : [loader]) });
  if (version) params.set("game_versions", JSON.stringify([version]));
  const res = await fetch(`${API}/project/${projectId}/version?${params}`, { headers: UA, cache: "no-store" });
  if (!res.ok) throw new Error("Modrinth sürüm hatası");
  const versions = (await res.json()) as { files: { url: string; filename: string; primary: boolean }[] }[];
  const file = versions[0]?.files.find((f) => f.primary) ?? versions[0]?.files[0];
  if (!file) throw new Error("Bu sürüm için dosya bulunamadı");
  if (!file.url.startsWith("https://cdn.modrinth.com/")) throw new Error("Beklenmeyen indirme adresi");
  return { url: file.url, filename: file.filename.replace(/[^\w.\-+]/g, "_"), dir: LOADERS[loader].dir };
}
