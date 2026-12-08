import { timingSafeEqual } from "node:crypto";
import { can, userFromToken } from "@/lib/auth";
import { getSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** AFK servisi, tarayıcıdaki hova_session anahtarını burada doğrular (tek hesap). */
export async function POST(req: Request) {
  const secret = await getSetting("afk.sharedSecret");
  if (!secret || !sameSecret(req.headers.get("x-hova-secret") ?? "", secret)) return new Response("forbidden", { status: 403 });
  const body = (await req.json().catch(() => ({}))) as { token?: string };
  if (typeof body.token !== "string" || body.token.length > 200) return Response.json({ user: null });
  const user = await userFromToken(body.token);
  if (!user) return Response.json({ user: null });
  return Response.json({
    user: { id: user.id, email: user.email, name: user.name, isAdmin: can(user, "settings.manage") },
  });
}
