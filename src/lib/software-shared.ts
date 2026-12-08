// İstemci tarafında da kullanılabilen yazılım yardımcıları (veritabanı içermez).

export const FAMILIES: Record<string, string> = {
  java: "Java (eklentili)",
  modded: "Modlu",
  vanilla: "Vanilla",
  bedrock: "Bedrock",
  proxy: "Proxy",
  other: "Diğer",
};

/** Sürüm seçimi bu yazılımda yapılabilir mi? (Bedrock sürümleri Java ile aynı değil, orada hep en son kurulur.) */
export const supportsVersion = (sw: { versionVariable: string | null; family: string } | null | undefined) => !!sw?.versionVariable && sw.family !== "bedrock";

