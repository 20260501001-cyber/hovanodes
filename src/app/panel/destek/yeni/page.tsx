import { and, eq, ne } from "drizzle-orm";
import { ActionForm } from "@/components/action-form";
import { Card, Field, Input, PageTitle, Select, Textarea } from "@/components/ui";
import { db } from "@/db";
import { products, services } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { createTicket } from "../../actions";

export default async function NewTicketPage() {
  const user = await requireUser();
  const myServices = await db
    .select({ id: services.id, name: products.name, domain: services.domain })
    .from(services)
    .innerJoin(products, eq(services.productId, products.id))
    .where(and(eq(services.userId, user.id), ne(services.status, "terminated")));
  return (
    <>
      <PageTitle>Yeni destek talebi</PageTitle>
      <Card>
        <ActionForm action={createTicket} submit="Gönder">
          <Field label="Konu"><Input name="subject" required /></Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Departman">
              <Select name="department">
                <option value="genel">Genel</option>
                <option value="teknik">Teknik</option>
                <option value="fatura">Fatura</option>
              </Select>
            </Field>
            <Field label="Öncelik">
              <Select name="priority">
                <option value="normal">Normal</option>
                <option value="yuksek">Yüksek</option>
                <option value="dusuk">Düşük</option>
              </Select>
            </Field>
            <Field label="İlgili hizmet">
              <Select name="serviceId">
                <option value="">Yok</option>
                {myServices.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}{s.domain ? ` (${s.domain})` : ""}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Mesaj"><Textarea name="body" rows={8} required className="font-sans" /></Field>
        </ActionForm>
      </Card>
    </>
  );
}
