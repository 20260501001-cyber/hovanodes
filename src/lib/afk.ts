import { getSettings } from "./settings";

// HovaAFK bot servisiyle iç iletişim. Servis ayrı süreçte çalışır, ortak gizli anahtarla konuşulur.

async function cfg() {
  const s = await getSettings(["afk.internalUrl", "afk.sharedSecret", "afk.publicUrl"]);
  return { url: s["afk.internalUrl"].replace(/\/$/, ""), secret: s["afk.sharedSecret"], publicUrl: s["afk.publicUrl"] };
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const c = await cfg();
  if (!c.secret) throw new Error("AFK servisi ortak anahtarı girilmemiş");
  const res = await fetch(c.url + path, {
    method: body ? "POST" : "GET",
    headers: { "X-Hova-Secret": c.secret, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`AFK servisi ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

export type AfkStats = { running: number; online: number; users: number; plans: { id: string; name: string; bots: number }[] };

export async function afkStats(): Promise<AfkStats | null> {
  try {
    return await call<AfkStats>("/internal/stats");
  } catch {
    return null;
  }
}

/** Kullanıcının AFK planını ayarlar (Polar ödemesi, deneme veya askı sonrası). */
export const setAfkPlan = (u: { email: string; name?: string | null }, plan: string, expiresAt: Date | null) =>
  call<{ ok: true }>("/internal/plan", { email: u.email, name: u.name ?? null, plan, expires: expiresAt ? expiresAt.getTime() : null });

export async function afkPublicUrl() {
  return (await cfg()).publicUrl;
}
