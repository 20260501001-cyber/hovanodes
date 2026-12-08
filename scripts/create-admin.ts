// Kullanım: npm run admin:create -- ornek@mail.com [şifre]
// Kullanıcı yoksa oluşturur, "Yönetici" rolünü (tam yetki) atar.
// Kullanıcı varsa ve şifre verildiyse şifresini de sıfırlar (2FA kapatılır).
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { roles, users } from "../src/db/schema";
import { canonicalEmail, hashPassword, randomPassword } from "../src/lib/security";

async function main() {
  const email = process.argv[2]?.toLowerCase();
  if (!email) throw new Error("E-posta verin: npm run admin:create -- ornek@mail.com");
  let [role] = await db.select().from(roles).where(eq(roles.name, "Yönetici"));
  if (!role) [role] = await db.insert(roles).values({ name: "Yönetici", permissions: ["*"] }).returning();

  const [existing] = await db.select().from(users).where(eq(users.email, email));
  if (existing) {
    const reset = process.argv[3];
    await db
      .update(users)
      .set({
        roleId: role.id,
        emailVerifiedAt: existing.emailVerifiedAt ?? new Date(),
        ...(reset ? { passwordHash: await hashPassword(reset), totpSecret: null, totpEnabled: false } : {}),
      })
      .where(eq(users.id, existing.id));
    console.log(reset ? `${email} artık Yönetici, şifre sıfırlandı (2FA kapatıldı).` : `${email} artık Yönetici.`);
  } else {
    const password = process.argv[3] ?? randomPassword();
    await db.insert(users).values({
      email,
      emailCanonical: canonicalEmail(email),
      name: "Yönetici",
      passwordHash: await hashPassword(password),
      roleId: role.id,
      emailVerifiedAt: new Date(),
    });
    console.log(`Yönetici oluşturuldu: ${email} / şifre: ${password}`);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
