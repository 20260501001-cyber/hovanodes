import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.APP_URL ?? "https://hovanodes.com";
  return [
    { url: base, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/afk`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/pazar`, changeFrequency: "daily", priority: 0.7 },
    { url: `${base}/sunucular`, changeFrequency: "daily", priority: 0.7 },
    { url: `${base}/kayit`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/gizlilik`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/kullanim-sartlari`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/iade-politikasi`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
