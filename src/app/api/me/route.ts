import { NextResponse } from "next/server";
import { can, getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Genel sayfaların üst menüsü için: giriş yapılmış mı? (önbelleğe alınan sayfalarda istemciden sorulur) */
export async function GET() {
  const user = await getCurrentUser().catch(() => null);
  return NextResponse.json(
    user ? { name: user.name || user.email.split("@")[0], admin: can(user, "admin.access") } : null,
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
