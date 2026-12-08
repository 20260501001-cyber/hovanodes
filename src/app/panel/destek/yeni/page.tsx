import { and, eq, ne } from "drizzle-orm";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Icon } from "@/components/icons";
import { InfoList } from "@/components/info-list";
import { Card, Field, Input, PageTitle, Select, Textarea } from "@/components/ui";
import { db } from "@/db";
import { products, services } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { createTicket } from "../../actions";

export const metadata = { title: "Yeni destek talebi" };

export default async function NewTicketPage() {
  const user = await requireUser();
  const myServices = await db
    .select({ id: services.id, name: products.name, domain: services.domain, title: services.listingTitle })
    .from(services)
    .innerJoin(products, eq(services.productId, products.id))
    .where(and(eq(services.userId, user.id), ne(services.status, "terminated")));
  return (
    <>
      <Link href="/panel/destek" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground">
        <Icon name="arrow" className="h-4 w-4 rotate-180" /> Destek talepleri
      </Link>
      <PageTitle description="Sorunu ne kadar net anlatırsan o kadar hızlı çözeriz.">Yeni destek talebi</PageTitle>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <ActionForm action={createTicket} submit="Talebi gönder" buttonClass="btn-mc !h-10" className="space-y-5">
            <Field label="Konu">
              <Input name="subject" required placeholder="Örnek: Sunucum açılırken hata veriyor" maxLength={120} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Departman">
                <Select name="department">
                  <option value="teknik">Teknik destek</option>
                  <option value="fatura">Fatura ve ödeme</option>
                  <option value="genel">Genel</option>
                </Select>
              </Field>
              <Field label="Öncelik">
                <Select name="priority" defaultValue="normal">
                  <option value="dusuk">Düşük</option>
                  <option value="normal">Normal</option>
                  <option value="yuksek">Yüksek (hizmet çalışmıyor)</option>
                </Select>
              </Field>
              <Field label="İlgili hizmet">
                <Select name="serviceId">
                  <option value="">Hizmetle ilgili değil</option>
                  {myServices.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title || s.name}
                      {s.domain ? ` (${s.domain})` : ""}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Mesajın" hint="Hata mesajını, ne zaman başladığını ve neler denediğini yazarsan yardımcı olur.">
              <Textarea name="body" rows={10} required className="!font-sans" />
            </Field>
          </ActionForm>
        </Card>
        <Card title="Hızlı çözüm için" icon="help">
          <InfoList
            items={[
              ["server", "Konsolu kontrol et", "Sunucu açılmıyorsa hizmet sayfasındaki konsolda son satırlardaki hata genelde sebebi gösterir."],
              ["key", "Şifre paylaşma", "Ekibimiz senden hiçbir zaman şifre istemez. Mesajına şifre yazma."],
              ["receipt", "Fatura numarası", "Ödeme sorunlarında fatura numarasını (HN-...) eklemeyi unutma."],
            ]}
          />
        </Card>
      </div>
    </>
  );
}
