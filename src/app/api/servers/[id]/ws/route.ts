import { websocketCredentials } from "@/lib/providers/pterodactyl";
import { pteroContext } from "@/lib/server-panel";

// Site içi konsol: tarayıcı bu token ile doğrudan Wings websocket'ine bağlanır.
export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const c = await pteroContext(id);
  if (!c) return new Response("forbidden", { status: 403 });
  try {
    return Response.json(await websocketCredentials(c.cfg, c.identifier));
  } catch (e) {
    console.error(e);
    return new Response("error", { status: 502 });
  }
}
