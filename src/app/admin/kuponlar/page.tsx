import { desc } from "drizzle-orm";
import { ActionForm } from "@/components/action-form";
import { Card, Field, Input, PageTitle, Table, Td, fmtDate } from "@/components/ui";
import { db } from "@/db";
import { coupons } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { deleteCoupon, saveCoupon } from "../actions";

export default async function CouponsPage() {
  await requirePermission("billing.manage");
  const rows = await db.select().from(coupons).orderBy(desc(coupons.createdAt));
  return (
    <div className="space-y-6">
      <PageTitle description="Yüzde veya sabit tutarlı indirim kodları. Polar tarafında aynı indirimi oluşturmayı unutma.">Kuponlar</PageTitle>
      <Table head={["Kod", "İndirim", "Kullanım", "Bitiş", "Polar indirim ID", ""]}>
        {rows.map((c) => (
          <tr key={c.id}>
            <Td className="font-mono">{c.code}</Td>
            <Td>{c.percentOff ? `%${c.percentOff}` : c.amountOffUsd ? `$${c.amountOffUsd}` : "-"}</Td>
            <Td>{c.usedCount}{c.maxUses !== null ? ` / ${c.maxUses}` : ""}</Td>
            <Td className="text-xs">{fmtDate(c.expiresAt)}</Td>
            <Td className="font-mono text-xs">{c.polarDiscountId ?? "-"}</Td>
            <Td><form action={deleteCoupon.bind(null, c.id)}><button className="text-xs text-red-400">Sil</button></form></Td>
          </tr>
        ))}
      </Table>
      <Card title="Yeni kupon">
        <ActionForm action={saveCoupon} submit="Ekle">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Kod"><Input name="code" required placeholder="HOVA10" /></Field>
            <Field label="Yüzde indirim"><Input name="percentOff" type="number" min={1} max={100} /></Field>
            <Field label="Sabit indirim (USD)"><Input name="amountOffUsd" type="number" step="0.01" /></Field>
            <Field label="En fazla kullanım"><Input name="maxUses" type="number" /></Field>
            <Field label="Bitiş tarihi"><Input name="expiresAt" type="date" /></Field>
            <Field label="Polar indirim ID" hint="Ödemede uygulanması için Polar'da aynı indirimi oluşturup ID'sini girin">
              <Input name="polarDiscountId" />
            </Field>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
