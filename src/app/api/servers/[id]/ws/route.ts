import { websocketCredentials } from "@/lib/providers/pterodactyl";
import { pteroContext } from "@/lib/server-panel";
import { syncPlacement } from "@/lib/provisioning";
import { ownedService } from "@/lib/ownership";

// Site içi konsol: tarayıcı bu token ile doğrudan Wings websocket'ine bağlanır.
// ?resync=1: bağlantı kurulamadıysa sunucunun Pterodactyl'deki yerini (node taşıma) önce kayda yansıt.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (new URL(req.url).searchParams.get("resync") && (await ownedService(id))) {
    await syncPlacement(id).catch((e) => console.error("[ws] resync", e));
  }
  const c = await pteroContext(id);
  if (!c) return new Response("forbidden", { status: 403 });
  try {
    return Response.json(await websocketCredentials(c.cfg, c.identifier));
  } catch (e) {
    console.error(e);
    // Kayıt eskimiş olabilir (ör. sunucu başka node'a taşındı): bir kez eşitleyip tekrar dene.
    try {
      if (await syncPlacement(id)) {
        const c2 = await pteroContext(id);
        if (c2) return Response.json(await websocketCredentials(c2.cfg, c2.identifier));
      }
    } catch (e2) {
      console.error("[ws] resync", e2);
    }
    return new Response("error", { status: 502 });
  }
}
