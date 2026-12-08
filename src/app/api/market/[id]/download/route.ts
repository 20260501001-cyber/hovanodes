import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { marketItems, marketPurchases } from "@/db/schema";
import { can, getCurrentUser } from "@/lib/auth";
import { uploadDir } from "@/lib/market";

export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("auth", { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("not found", { status: 404 });
  const [item] = await db.select().from(marketItems).where(eq(marketItems.id, id));
  if (!item) return new Response("not found", { status: 404 });
  const [bought] = await db
    .select({ id: marketPurchases.id })
    .from(marketPurchases)
    .where(and(eq(marketPurchases.itemId, id), eq(marketPurchases.buyerId, user.id)));
  if (!bought && item.sellerId !== user.id && !can(user, "products.manage")) return new Response("forbidden", { status: 403 });
  const file = path.join(uploadDir(), path.basename(item.filePath));
  const st = await stat(file).catch(() => null);
  if (!st) return new Response("missing", { status: 404 });
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(st.size),
      "Content-Disposition": `attachment; filename="${item.fileName}"`,
    },
  });
}
