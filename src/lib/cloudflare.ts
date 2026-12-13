import { getSettings } from "./settings";

// Cloudflare DNS: sunucular için <isim>.<alan adı> A kaydı + Minecraft SRV kaydı.

const RESERVED = new Set(["www", "mail", "panel", "admin", "api", "afk", "ftp", "smtp", "ns1", "ns2", "status", "destek", "play"]);

export function validSubdomain(name: string): string | null {
  const n = name.trim().toLowerCase();
  if (!/^[a-z0-9]([a-z0-9-]{1,28}[a-z0-9])$/.test(n)) return "3-30 karakter; harf, rakam ve tire kullanılabilir.";
  if (RESERVED.has(n)) return "Bu isim kullanılamaz.";
  return null;
}

async function cfg() {
  const s = await getSettings(["cloudflare.apiToken", "cloudflare.zoneId", "cloudflare.domain"]);
  return { token: s["cloudflare.apiToken"], zone: s["cloudflare.zoneId"], domain: s["cloudflare.domain"].replace(/^\./, "") };
}

export async function subdomainDomain(): Promise<string | null> {
  const c = await cfg();
  return c.token && c.zone && c.domain ? c.domain : null;
}

async function cf<T>(path: string, init: RequestInit = {}): Promise<T> {
  const c = await cfg();
  const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${c.zone}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json()) as { success: boolean; errors?: { message: string }[]; result: T };
  if (!data.success) throw new Error("Cloudflare: " + (data.errors?.map((e) => e.message).join(", ") || res.status));
  return data.result;
}

/** Cloudflare'de bu isimle kayıt var mı? */
export async function dnsExists(name: string): Promise<boolean> {
  const c = await cfg();
  const r = await cf<unknown[]>(`/dns_records?name=${encodeURIComponent(`${name}.${c.domain}`)}`);
  return r.length > 0;
}

/** A + SRV kaydı oluşturur, kayıt ID'lerini döner. */
export async function createServerRecords(name: string, ip: string, port: number): Promise<string[]> {
  const c = await cfg();
  const host = `${name}.${c.domain}`;
  const ids: string[] = [];
  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(ip);
  const a = await cf<{ id: string }>("/dns_records", {
    method: "POST",
    body: JSON.stringify({ type: isIp ? "A" : "CNAME", name: host, content: ip, ttl: 1, proxied: false, comment: "Hova Nodes" }),
  });
  ids.push(a.id);
  if (port !== 25565) {
    const srv = await cf<{ id: string }>("/dns_records", {
      method: "POST",
      body: JSON.stringify({
        type: "SRV",
        name: `_minecraft._tcp.${host}`,
        data: { priority: 0, weight: 5, port, target: host },
        ttl: 1,
        comment: "Hova Nodes",
      }),
    });
    ids.push(srv.id);
  }
  return ids;
}

export async function deleteRecords(ids: string[]) {
  for (const id of ids) {
    try {
      await cf(`/dns_records/${id}`, { method: "DELETE" });
    } catch (e) {
      console.error("[cloudflare] silinemedi", id, e);
    }
  }
}
