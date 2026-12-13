import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { getSettings } from "./settings";

/** Resend ile e-posta gönderir. Anahtar yoksa konsola yazar (geliştirme). */
export async function sendMail(to: string, subject: string, html: string) {
  const s = await getSettings(["resend.apiKey", "mail.from"]);
  if (!s["resend.apiKey"]) {
    console.log(`[mail] (Resend anahtarı yok) ${to} | ${subject}\n${html}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${s["resend.apiKey"]}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: s["mail.from"], to, subject, html }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) console.error("[mail] Resend hatası", res.status, await res.text());
}

export function mailLayout(title: string, body: string, cta?: { href: string; label: string }) {
  const button = cta
    ? `<p><a href="${cta.href}" style="display:inline-block;background:#fff;color:#000;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${cta.label}</a></p>`
    : "";
  return `<div style="background:#07070a;color:#ededf0;font-family:Arial,sans-serif;padding:32px">
  <h2 style="margin-top:0">${title}</h2><div style="color:#c5c5cf;line-height:1.6">${body}</div>${button}
  <p style="color:#666;font-size:12px;margin-top:32px">Hova Nodes</p></div>`;
}

/** Discord kanalına bildirim (webhook). */
export async function notifyDiscord(content: string) {
  const s = await getSettings(["discord.webhookUrl"]);
  const url = s["discord.webhookUrl"];
  if (!url) return;
  await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: content.slice(0, 1900), allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(10_000),
  }).catch((e) => console.error("[discord]", e));
}

export async function audit(actorId: string | null, action: string, target?: string, meta?: Record<string, unknown>) {
  await db.insert(auditLogs).values({ actorId, action, target, meta });
}

/** Cloudflare Turnstile doğrulaması. Anahtar girilmemişse atlanır. */
export async function verifyTurnstile(token: string | null, ip: string): Promise<boolean> {
  const s = await getSettings(["turnstile.secretKey"]);
  if (!s["turnstile.secretKey"]) return true;
  if (!token) return false;
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret: s["turnstile.secretKey"], response: token, remoteip: ip }),
  });
  const data = (await res.json()) as { success: boolean };
  return data.success;
}
