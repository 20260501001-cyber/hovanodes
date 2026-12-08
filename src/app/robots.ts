import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL ?? "https://hovanodes.com";
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/panel", "/admin", "/api"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
