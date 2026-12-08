import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/db";
import { marketItems } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { notifyDiscord } from "@/lib/notify";
import { randomToken } from "@/lib/security";
import { getBool, getNumber } from "@/lib/settings";
import { MARKET_CATEGORIES, uploadDir } from "@/lib/market";

const EXT = /\.(zip|rar|7z|tar\.gz|tgz|jar|mcworld|mcpack|sk|yml|yaml|json|schem|schematic|litematic)$/i;

function back(msg: string, ok = false) {
  return new Response(null, { status: 303, headers: { Location: `/panel/pazar?${ok ? "ok" : "hata"}=${encodeURIComponent(msg)}` } });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("auth", { status: 401 });
  if (!(await getBool("market.enabled"))) return back("Pazar yeri kapalı.");
  if (!user.emailVerifiedAt) return back("Satış için e-postanı onayla.");
  const fd = await req.formData();
  const title = String(fd.get("title") ?? "").trim().slice(0, 80);
  const description = String(fd.get("description") ?? "").trim().slice(0, 4000);
  const category = String(fd.get("category") ?? "");
  const price = Number(fd.get("price"));
  const file = fd.get("file");
  if (title.length < 4 || description.length < 20) return back("Başlık (4+) ve açıklama (20+ karakter) girin.");
  if (!(category in MARKET_CATEGORIES)) return back("Kategori seçin.");
  if (!(price >= 0 && price <= 500)) return back("Fiyat 0-500 USD arası olmalı.");
  if (!(file instanceof File) || file.size === 0) return back("Dosya seçin.");
  const maxMb = (await getNumber("market.maxFileMb")) || 100;
  if (file.size > maxMb * 1024 * 1024) return back(`Dosya en fazla ${maxMb} MB olabilir.`);
  const safeName = file.name.replace(/[^\w.\-]/g, "_").slice(-100);
  if (!EXT.test(safeName)) return back("Desteklenmeyen dosya türü.");

  const stored = `${randomToken(16)}-${safeName}`;
  await mkdir(uploadDir(), { recursive: true });
  await writeFile(path.join(uploadDir(), stored), Buffer.from(await file.arrayBuffer()));
  const slug =
    title.toLowerCase().replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) + "-" + randomToken(4).toLowerCase().replace(/[^a-z0-9]/g, "x");
  await db.insert(marketItems).values({
    sellerId: user.id,
    slug,
    title,
    description,
    category,
    priceUsd: price.toFixed(2),
    fileName: safeName,
    filePath: stored,
    fileSize: file.size,
  });
  await notifyDiscord(`🛒 Pazar yerinde onay bekleyen ürün: **${title}** (${user.email})`);
  return back("Ürünün onaya gönderildi.", true);
}
