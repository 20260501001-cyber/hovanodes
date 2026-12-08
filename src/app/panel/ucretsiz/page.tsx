import { and, eq, ne } from "drizzle-orm";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Icon } from "@/components/icons";
import { InfoList, SpecTile } from "@/components/info-list";
import { SubdomainInput } from "@/components/subdomain-input";
import { Alert, Card, Empty, Field, PageTitle } from "@/components/ui";
import { subdomainDomain } from "@/lib/cloudflare";
import { db } from "@/db";
import { products, services } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getNumber } from "@/lib/settings";
import { claimFreeServer } from "../actions";
import { SoftwarePicker } from "@/components/software-picker";
import { EulaCheckbox } from "@/components/eula-checkbox";
import { javaVersions } from "@/lib/mc-versions";
import { defaultSoftwareId, softwareFor } from "@/lib/software";

export const metadata = { title: "Ücretsiz sunucu" };

export default async function FreePage() {
  const user = await requireUser();
  const [product] = await db.select().from(products).where(and(eq(products.isFree, true), eq(products.category, "minecraft"), eq(products.visible, true)));
  const domain = await subdomainDomain();
  const idleMin = (await getNumber("sleep.idleMinutes")) || 15;
  const deleteDays = (await getNumber("free.inactiveDeleteDays")) || 10;
  const [existing] = product
    ? await db
        .select({ id: services.id })
        .from(services)
        .where(and(eq(services.userId, user.id), eq(services.productId, product.id), ne(services.status, "terminated")))
    : [];
  const software = product ? await softwareFor(product) : [];
  const versions = software.some((s) => s.versionVariable) ? await javaVersions() : [];
  const specs = (product?.specs ?? {}) as { memory?: number; cpu?: number; disk?: number };

  return (
    <>
      <PageTitle description="Her hesaba bir tane, süresiz. Kart bilgisi istemiyoruz.">Ücretsiz Minecraft sunucusu</PageTitle>
      {!product ? (
        <Empty icon="gift">Şu an ücretsiz paket sunulmuyor. Duyurular için panelin üstündeki bildirimleri takip et.</Empty>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
          <div className="space-y-6">
            <section className="card-mc p-6">
              <div className="flex items-center gap-4">
                <span className="thumb-grass h-9 w-9 shrink-0 rounded-lg" />
                <div>
                  <p className="text-[16px] font-semibold">{product.name}</p>
                  <p className="text-[14px] text-muted">Paper, Purpur, Fabric, Forge ve diğer yazılımlar</p>
                </div>
              </div>
              <div className="mt-6 grid grid-cols-3 gap-3">
                <SpecTile label="Bellek" value={specs.memory ? `${specs.memory / 1024} GB` : "-"} />
                <SpecTile label="İşlemci" value={specs.cpu ? `%${specs.cpu}` : "-"} />
                <SpecTile label="Disk" value={specs.disk ? `${specs.disk / 1024} GB` : "-"} />
              </div>
            </section>
            <Card title="Bilmen gerekenler" icon="help">
              <InfoList
                items={[
                  ["mail", "E-posta onayı gerekli", "Çoklu hesap açılmasını önlemek için ücretsiz sunucu sadece onaylı hesaplara verilir."],
                  ["bolt", "Oyuncu yokken uyur", `İçeride ${idleMin} dakika oyuncu olmazsa sunucu uykuya geçer. Panelden tek tıkla uyandırırsın.`],
                  ["calendar", "Kullanılmazsa silinir", `${deleteDays} gün boyunca hiç kullanılmayan ücretsiz sunucular, önceden e-postayla haber verilerek silinir.`],
                  ["shield", "Kurallar", "Kripto madenciliği, DDoS aracı ve proxy çalıştırmak yasaktır. Tespit edilirse sunucu otomatik askıya alınır."],
                ]}
              />
            </Card>
          </div>

          <aside className="card-mc h-fit p-6">
            {existing ? (
              <div className="space-y-4">
                <p className="text-[16px] font-semibold">Ücretsiz sunucun hazır</p>
                <p className="text-[14px] leading-relaxed text-muted">Her hesap bir ücretsiz sunucu alabilir. Seninki zaten açık.</p>
                <Link href={`/panel/hizmet/${existing.id}`} className="btn-mc w-full !h-10">
                  Sunucuma git <Icon name="arrow" />
                </Link>
                <Link href="/panel/deneme" className="btn-mc-ghost w-full">Daha güçlü paketi ücretsiz dene</Link>
              </div>
            ) : user.emailVerifiedAt ? (
              <ActionForm action={claimFreeServer} submit="Ücretsiz sunucumu oluştur" buttonClass="btn-mc w-full !h-10" className="space-y-5">
                <div>
                  <p className="text-[16px] font-semibold">Sunucunu oluştur</p>
                  <p className="mt-1 text-[14px] text-muted">Kurulum genelde bir dakikadan kısa sürer.</p>
                </div>
                <SoftwarePicker versions={versions} list={software.map(({ id, name, family, description, versionVariable }) => ({ id, name, family, description, versionVariable }))} defaultId={product ? defaultSoftwareId(product, software) : null} compact />
                {domain && (
                  <Field label="Bağlantı adresi" hint="Oyuncuların sunucuna bu adresle bağlanır. Boş bırakırsan otomatik verilir.">
                    <SubdomainInput domain={domain} />
                  </Field>
                )}
              <EulaCheckbox />
              </ActionForm>
            ) : (
              <div className="space-y-4">
                <Alert tone="gold">Ücretsiz sunucu almak için önce e-posta adresini onaylaman gerekiyor.</Alert>
                <Link href="/panel/hesap" className="btn-mc-ghost w-full">Onay e-postasını tekrar gönder</Link>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
