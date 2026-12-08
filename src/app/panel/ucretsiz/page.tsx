import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { SubdomainInput } from "@/components/subdomain-input";
import { Card, Field, PageTitle } from "@/components/ui";
import { subdomainDomain } from "@/lib/cloudflare";
import { db } from "@/db";
import { products } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { claimFreeServer } from "../actions";

export default async function FreePage() {
  const user = await requireUser();
  const [product] = await db.select().from(products).where(and(eq(products.isFree, true), eq(products.category, "minecraft"), eq(products.visible, true)));
  const domain = await subdomainDomain();
  const specs = (product?.specs ?? {}) as { memory?: number; cpu?: number; disk?: number };
  return (
    <>
      <PageTitle>Ücretsiz Minecraft sunucusu</PageTitle>
      <Card>
        {!product ? (
          <p className="text-sm text-muted">Şu an ücretsiz paket tanımlı değil.</p>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted">
              Her hesaba 1 adet. {specs.memory ? `${specs.memory / 1024} GB RAM, %${specs.cpu} CPU, ${(specs.disk ?? 0) / 1024} GB disk.` : ""}
            </p>
            <ul className="list-inside list-disc text-sm text-muted">
              <li>E-posta onayı gereklidir.</li>
              <li>Oyuncu yokken sunucu uykuya geçer, panelden tek tıkla uyandırırsın.</li>
              <li>Uzun süre kullanılmayan ücretsiz sunucular silinir.</li>
              <li>Madencilik, DDoS aracı ve proxy kullanımı yasaktır.</li>
            </ul>
            {user.emailVerifiedAt ? (
              <ActionForm action={claimFreeServer} submit="Ücretsiz sunucumu oluştur">
                {domain && (
                  <Field label="Bağlantı adresi" hint="Oyuncuların sunucuna bağlanırken kullanacağı adres">
                    <SubdomainInput domain={domain} />
                  </Field>
                )}
              </ActionForm>
            ) : (
              <p className="text-sm">Önce e-postanızı onaylayın. <Link href="/panel" className="underline">Panele dön</Link></p>
            )}
          </div>
        )}
      </Card>
    </>
  );
}
