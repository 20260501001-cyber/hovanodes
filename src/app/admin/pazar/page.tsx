import { desc, eq } from "drizzle-orm";
import { ActionForm } from "@/components/action-form";
import { Card, Empty, Field, fmtDate, Input, PageTitle, Select, Table, Td } from "@/components/ui";
import { db } from "@/db";
import { marketItems, users, withdrawals } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { fmtSize, MARKET_CATEGORIES } from "@/lib/market";
import { adminAdjustBalance, processWithdrawal, revealDetails, setItemStatus } from "@/app/pazar/actions";

export const metadata = { title: "Pazar yeri" };

const LABEL: Record<string, string> = { pending: "Onay bekliyor", approved: "Yayında", rejected: "Reddedildi", hidden: "Gizli" };

export default async function AdminMarket() {
  await requirePermission("products.manage");
  const [items, wds] = await Promise.all([
    db
      .select({ item: marketItems, seller: users.email })
      .from(marketItems)
      .innerJoin(users, eq(marketItems.sellerId, users.id))
      .orderBy(marketItems.status, desc(marketItems.createdAt))
      .limit(200),
    db
      .select({ w: withdrawals, email: users.email })
      .from(withdrawals)
      .innerJoin(users, eq(withdrawals.userId, users.id))
      .orderBy(withdrawals.status, desc(withdrawals.createdAt))
      .limit(100),
  ]);
  return (
    <div className="space-y-6">
      <PageTitle description="Onay bekleyen ürünler, satıcılar ve para çekme talepleri.">Pazar yeri</PageTitle>
      <p className="text-sm text-muted">Komisyon, en az çekim ve dosya boyutu Ayarlar → Pazar yeri bölümünden değişir.</p>
      <Card title="Ürünler">
        {items.length === 0 ? (
          <Empty>Ürün yok.</Empty>
        ) : (
          <Table head={["Ürün", "Satıcı", "Fiyat", "Dosya", "Durum", "İşlem"]}>
            {items.map(({ item, seller }) => (
              <tr key={item.id}>
                <Td>
                  <span className="font-medium">{item.title}</span>
                  <span className="block text-xs text-muted">{MARKET_CATEGORIES[item.category]} · {item.sales} satış</span>
                  <span className="block max-w-sm truncate text-xs text-muted">{item.description}</span>
                </Td>
                <Td>{seller}</Td>
                <Td>${item.priceUsd}</Td>
                <Td><a className="font-semibold text-accent hover:underline" href={`/api/market/${item.id}/download`}>{item.fileName} ({fmtSize(item.fileSize)})</a></Td>
                <Td>{LABEL[item.status]}</Td>
                <Td>
                  <ActionForm action={setItemStatus} submit="Uygula" className="flex flex-wrap items-center gap-2" buttonClass="btn-mc-ghost">
                    <input type="hidden" name="id" value={item.id} />
                    <Select name="status" defaultValue={item.status === "pending" ? "approved" : item.status} className="w-32">
                      <option value="approved">Onayla</option>
                      <option value="rejected">Reddet</option>
                      <option value="hidden">Gizle</option>
                      <option value="pending">Beklet</option>
                    </Select>
                    <Input name="reason" placeholder="Not (reddederken)" className="w-40" />
                  </ActionForm>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="Para çekme talepleri">
        {wds.length === 0 ? (
          <Empty>Talep yok.</Empty>
        ) : (
          <Table head={["Tarih", "Kullanıcı", "Tutar", "Durum", "Bilgi", "İşlem"]}>
            {wds.map(({ w, email }) => (
              <tr key={w.id}>
                <Td>{fmtDate(w.createdAt)}</Td>
                <Td>{email}</Td>
                <Td>${w.amountUsd}</Td>
                <Td>{w.status === "pending" ? "Bekliyor" : w.status === "paid" ? "Ödendi" : "Reddedildi"}</Td>
                <Td>
                  <ActionForm action={revealDetails} submit="Göster" className="" buttonClass="btn-xs">
                    <input type="hidden" name="id" value={w.id} />
                  </ActionForm>
                </Td>
                <Td>
                  {w.status === "pending" && (
                    <ActionForm action={processWithdrawal} submit="Uygula" className="flex flex-wrap items-center gap-2" buttonClass="btn-mc-ghost">
                      <input type="hidden" name="id" value={w.id} />
                      <Select name="op" className="w-36">
                        <option value="paid">Ödendi</option>
                        <option value="reject">Reddet (iade)</option>
                      </Select>
                      <Input name="note" placeholder="Not" className="w-32" />
                    </ActionForm>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="Bakiye düzelt">
        <ActionForm action={adminAdjustBalance} submit="Uygula" className="grid gap-4 md:grid-cols-4 md:items-end">
          <Field label="E-posta"><Input name="email" type="email" required /></Field>
          <Field label="Tutar (USD, eksi = düş)"><Input name="amount" type="number" step="0.01" required /></Field>
          <Field label="Not"><Input name="note" /></Field>
        </ActionForm>
      </Card>
    </div>
  );
}
