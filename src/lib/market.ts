import path from "node:path";

export const MARKET_CATEGORIES: Record<string, string> = {
  harita: "Harita",
  "eklenti-ayari": "Eklenti ayarı",
  skript: "Skript",
  modpack: "Modpack",
  "kaynak-paketi": "Kaynak paketi",
  diger: "Diğer",
};

export const uploadDir = () => process.env.UPLOAD_DIR ?? path.join(process.cwd(), "data", "uploads");

export const fmtSize = (b: number) => (b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.ceil(b / 1024) + " KB");
