import { eq } from "drizzle-orm";
import { db } from "@/db";
import { services } from "@/db/schema";
import { can, requireUser } from "./auth";

/** Hizmet kullanıcıya aitse (veya yetkili personelse) döner, değilse null. */
export async function ownedService(serviceId: string) {
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(serviceId)) return null;
  const [s] = await db.select().from(services).where(eq(services.id, serviceId));
  if (!s) return null;
  if (s.userId !== user.id && !can(user, "services.manage")) return null;
  return s;
}
