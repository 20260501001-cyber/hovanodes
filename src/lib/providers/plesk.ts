// Plesk REST API v2 istemcisi (Plesk Obsidian / Onyx 17.8+).
// Adres: https://<sunucu IP'si veya alan adı>:8443/api/v2
// Kimlik doğrulama iki şekilde olur:
//   - Yönetici kullanıcı adı + şifre (HTTP Basic)
//   - Secret key: X-API-Key başlığı. Plesk sunucusunda `plesk bin secret_key -c -ip-address <bu sitenin IP'si> -description hova`
//     ile oluşturulur. Anahtar o IP'ye bağlıdır; farklı IP'den gelen istek 401 alır.
// Abonelik işlemleri Plesk CLI uç noktası (/api/v2/cli/<araç>/call) üzerinden yapılır.

import https from "node:https";
import http from "node:http";

export type PleskConfig = {
  baseUrl: string;
  authMode: "key" | "password";
  apiKey: string; // secret key ya da şifre
  username?: string | null;
  verifyTls?: boolean;
};

export class PleskError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}

/** "1.2.3.4", "panel.site.com", "https://panel.site.com:8443/" gibi girdileri https://host:8443 biçimine getirir. */
export function normalizePleskUrl(raw: string): string | null {
  let s = raw.trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  try {
    const u = new URL(s);
    if (!u.hostname) return null;
    const port = u.port || (u.protocol === "http:" ? "8880" : "8443");
    return `${u.protocol}//${u.hostname}:${port}`;
  } catch {
    return null;
  }
}

function explain(e: NodeJS.ErrnoException, host: string): string {
  switch (e.code) {
    case "ENOTFOUND":
    case "EAI_AGAIN":
      return `${host} adresi çözülemedi. IP ya da alan adını kontrol et.`;
    case "ECONNREFUSED":
      return `${host} bağlantıyı reddetti. Port (genelde 8443) kapalı ya da yanlış olabilir.`;
    case "ETIMEDOUT":
    case "ECONNRESET":
      return `${host} yanıt vermedi. Güvenlik duvarında 8443 portunun bu sunucuya açık olduğundan emin ol.`;
    case "DEPTH_ZERO_SELF_SIGNED_CERT":
    case "SELF_SIGNED_CERT_IN_CHAIN":
    case "UNABLE_TO_VERIFY_LEAF_SIGNATURE":
    case "ERR_TLS_CERT_ALTNAME_INVALID":
    case "CERT_HAS_EXPIRED":
      return `SSL sertifikası doğrulanamadı (${e.code}). Plesk kendi imzalı sertifika kullanıyorsa "SSL sertifikasını doğrula" seçeneğini kapat ya da panele geçerli bir sertifika kur.`;
    default:
      return `Bağlantı hatası: ${e.message}`;
  }
}

async function request<T>(cfg: PleskConfig, method: string, path: string, body?: unknown): Promise<T> {
  const base = normalizePleskUrl(cfg.baseUrl);
  if (!base) throw new PleskError("Plesk adresi geçersiz.");
  const url = new URL(base + "/api/v2" + path);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (cfg.authMode === "password") {
    headers.Authorization = "Basic " + Buffer.from(`${cfg.username ?? "admin"}:${cfg.apiKey}`).toString("base64");
  } else {
    headers["X-API-Key"] = cfg.apiKey;
  }
  const payload = body === undefined ? undefined : JSON.stringify(body);
  if (payload) {
    headers["Content-Type"] = "application/json";
    headers["Content-Length"] = String(Buffer.byteLength(payload));
  }
  const lib = url.protocol === "http:" ? http : https;

  const { status, text } = await new Promise<{ status: number; text: string }>((resolve, reject) => {
    const req = lib.request(
      url,
      { method, headers, timeout: 30_000, ...(url.protocol === "https:" ? { rejectUnauthorized: cfg.verifyTls !== false } : {}) },
      (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, text: data }));
      },
    );
    req.on("timeout", () => req.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })));
    req.on("error", (e: NodeJS.ErrnoException) => reject(new PleskError(explain(e, url.host))));
    if (payload) req.write(payload);
    req.end();
  });

  if (status === 401)
    throw new PleskError(
      cfg.authMode === "password"
        ? "Plesk kullanıcı adı ya da şifre hatalı."
        : "API anahtarı kabul edilmedi. Anahtar yanlış olabilir ya da bu sitenin IP adresine bağlı oluşturulmamış olabilir.",
      401,
    );
  if (status === 403) throw new PleskError("Plesk erişimi reddetti. Panelde REST API'nin açık olduğunu ve bu IP'nin engellenmediğini kontrol et.", 403);
  if (status === 404) throw new PleskError(`Plesk'te ${path} bulunamadı. Plesk sürümünün 17.8 ya da üstü olduğundan emin ol.`, 404);
  if (status < 200 || status >= 300) {
    let msg = text.slice(0, 300);
    try {
      const j = JSON.parse(text) as { message?: string; errors?: unknown };
      msg = j.message ?? msg;
    } catch {}
    throw new PleskError(`Plesk API ${status}: ${msg}`, status);
  }
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new PleskError("Plesk'ten beklenmeyen yanıt geldi. Adresin Plesk paneline (8443) gittiğinden emin ol.");
  }
}

async function cli(cfg: PleskConfig, command: string, params: string[]) {
  const r = await request<{ code: number; stdout: string; stderr: string }>(cfg, "POST", `/cli/${command}/call`, { params });
  if (r.code !== 0) throw new PleskError(`Plesk ${command} hata verdi: ${(r.stderr || r.stdout).trim().slice(0, 300)}`);
  return r.stdout;
}

/* ---------- Sunucu ---------- */

export type PleskServer = { hostname: string; panel_version: string; platform: string; guid?: string };

export const serverInfo = (cfg: PleskConfig) => request<PleskServer>(cfg, "GET", "/server");

type PleskIp = { ipv4?: string; ipv6?: string; type?: string; interface?: string };

/** Abonelikler için kullanılacak IPv4: önce paylaşımlı (shared) olan. */
export async function serverIp(cfg: PleskConfig): Promise<string> {
  const ips = await request<PleskIp[]>(cfg, "GET", "/server/ips").catch(() => [] as PleskIp[]);
  const v4 = ips.filter((i) => i.ipv4);
  const pick = v4.find((i) => i.type === "shared") ?? v4[0];
  if (pick?.ipv4) return pick.ipv4;
  const out = await cli(cfg, "ipmanage", ["--ip_list"]);
  const m = out.match(/(\d{1,3}(?:\.\d{1,3}){3})/);
  if (!m) throw new PleskError("Plesk sunucusunda IP adresi bulunamadı.");
  return m[1];
}

export async function listServicePlans(cfg: PleskConfig): Promise<string[]> {
  const out = await cli(cfg, "service_plan", ["--list"]);
  return out
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

/** Bağlantıyı uçtan uca dener: kimlik, sürüm, IP ve planlar. */
export async function testConnection(cfg: PleskConfig) {
  const info = await serverInfo(cfg);
  const [ip, plans] = await Promise.all([serverIp(cfg).catch(() => null), listServicePlans(cfg).catch(() => [] as string[])]);
  return { hostname: info.hostname, version: info.panel_version, ip, plans };
}

/* ---------- Müşteri ve abonelik ---------- */

export async function findOrCreateCustomer(
  cfg: PleskConfig,
  c: { login: string; name: string; email: string; password: string; externalId: string },
): Promise<number> {
  const existing = await request<{ id: number; login: string }[]>(cfg, "GET", `/clients?login=${encodeURIComponent(c.login)}`).catch(() => []);
  const hit = Array.isArray(existing) ? existing.find((x) => x.login === c.login) : undefined;
  if (hit) return hit.id;
  const created = await request<{ id: number }>(cfg, "POST", "/clients", {
    name: c.name,
    login: c.login,
    password: c.password,
    email: c.email,
    type: "customer",
    external_id: c.externalId,
  });
  return created.id;
}

export async function createSubscription(
  cfg: PleskConfig,
  s: { domain: string; ownerLogin: string; plan: string; ftpLogin: string; password: string },
) {
  const ip = await serverIp(cfg);
  await cli(cfg, "subscription", ["--create", s.domain, "-owner", s.ownerLogin, "-service-plan", s.plan, "-ip", ip, "-login", s.ftpLogin, "-passwd", s.password]);
}

export const suspendSubscription = (cfg: PleskConfig, domain: string) => cli(cfg, "subscription", ["--webspace-off", domain]);
export const unsuspendSubscription = (cfg: PleskConfig, domain: string) => cli(cfg, "subscription", ["--webspace-on", domain]);
export const removeSubscription = (cfg: PleskConfig, domain: string) => cli(cfg, "subscription", ["--remove", domain]);
