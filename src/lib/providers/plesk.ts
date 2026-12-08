// Plesk REST API v2 istemcisi. Abonelik işlemleri Plesk CLI uç noktası (/api/v2/cli/...) üzerinden yapılır.
// API anahtarı Plesk sunucusunda `plesk bin secret_key -c -ip-address <site IP>` ile oluşturulur.

export type PleskConfig = { baseUrl: string; apiKey: string };

async function call<T>(cfg: PleskConfig, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(cfg.baseUrl.replace(/\/$/, "") + "/api/v2" + path, {
    ...init,
    headers: { "X-API-Key": cfg.apiKey, Accept: "application/json", "Content-Type": "application/json" },
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Plesk API ${res.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

async function cli(cfg: PleskConfig, command: string, params: string[]) {
  const r = await call<{ code: number; stdout: string; stderr: string }>(cfg, `/cli/${command}/call`, {
    method: "POST",
    body: JSON.stringify({ params }),
  });
  if (r.code !== 0) throw new Error(`Plesk CLI ${command} hata: ${r.stderr || r.stdout}`);
  return r.stdout;
}

export async function findOrCreateCustomer(
  cfg: PleskConfig,
  c: { login: string; name: string; email: string; password: string; externalId: string },
): Promise<number> {
  const existing = await call<{ id: number; login: string }[]>(cfg, `/clients?login=${encodeURIComponent(c.login)}`).catch(
    () => [],
  );
  const hit = Array.isArray(existing) ? existing.find((x) => x.login === c.login) : undefined;
  if (hit) return hit.id;
  const created = await call<{ id: number }>(cfg, "/clients", {
    method: "POST",
    body: JSON.stringify({
      name: c.name,
      login: c.login,
      password: c.password,
      email: c.email,
      type: "customer",
      external_id: c.externalId,
    }),
  });
  return created.id;
}

export async function serverIp(cfg: PleskConfig): Promise<string> {
  const out = await cli(cfg, "ipmanage", ["--ip_list"]);
  const m = out.match(/(\d{1,3}(?:\.\d{1,3}){3})/);
  if (!m) throw new Error("Plesk sunucusunda IP bulunamadı");
  return m[1];
}

export async function createSubscription(
  cfg: PleskConfig,
  s: { domain: string; ownerLogin: string; plan: string; ftpLogin: string; password: string },
) {
  const ip = await serverIp(cfg);
  await cli(cfg, "subscription", [
    "--create", s.domain,
    "-owner", s.ownerLogin,
    "-service-plan", s.plan,
    "-ip", ip,
    "-login", s.ftpLogin,
    "-passwd", s.password,
  ]);
}

export const suspendSubscription = (cfg: PleskConfig, domain: string) => cli(cfg, "subscription", ["--webspace-off", domain]);
export const unsuspendSubscription = (cfg: PleskConfig, domain: string) => cli(cfg, "subscription", ["--webspace-on", domain]);
export const removeSubscription = (cfg: PleskConfig, domain: string) => cli(cfg, "subscription", ["--remove", domain]);

export async function listServicePlans(cfg: PleskConfig): Promise<string[]> {
  const out = await cli(cfg, "service_plan", ["--list"]);
  return out.split("\n").map((l) => l.trim()).filter(Boolean);
}
