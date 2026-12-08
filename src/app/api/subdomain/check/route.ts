import { eq } from "drizzle-orm";
import { db } from "@/db";
import { services } from "@/db/schema";
import { dnsExists, subdomainDomain, validSubdomain } from "@/lib/cloudflare";

// Siparişte bağlantı adresi uygunluk kontrolü.
export async function GET(req: Request) {
  const name = (new URL(req.url).searchParams.get("name") ?? "").toLowerCase();
  const domain = await subdomainDomain();
  if (!domain) return Response.json({ enabled: false });
  const err = validSubdomain(name);
  if (err) return Response.json({ enabled: true, domain, available: false, reason: err });
  const [taken] = await db.select({ id: services.id }).from(services).where(eq(services.subdomain, name));
  const exists = taken ? true : await dnsExists(name).catch(() => true);
  return Response.json({ enabled: true, domain, available: !exists, reason: exists ? "Bu isim kullanılıyor." : null });
}
