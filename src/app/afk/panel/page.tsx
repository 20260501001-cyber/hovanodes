import { redirect } from "next/navigation";
import { afkPublicUrl } from "@/lib/afk";

export const dynamic = "force-dynamic";

/** Girişten sonra AFK paneline yönlendirir (dış adres doğrudan "next" olarak kabul edilmez). */
export default async function AfkPanelRedirect() {
  const url = await afkPublicUrl();
  redirect(url ? url.replace(/\/$/, "") + "/dashboard" : "/afk");
}
