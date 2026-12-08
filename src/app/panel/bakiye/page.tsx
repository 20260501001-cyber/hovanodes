import { desc, eq } from "drizzle-orm";
import { ActionForm } from "@/components/action-form";
import { Money } from "@/components/currency";
import { Badge, Card, Empty, Field, fmtDate, Input, PageTitle, Table, Td, Textarea } from "@/components/ui";
import { db } from "@/db";
import { walletTransactions, withdrawals } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getNumber, getSetting } from "@/lib/settings";
import { topup, withdraw } from "@/app/pazar/actions";

export const metadata = { title: "Bakiye" };

const KIND: Record<string, string> = {
  topup: "Yükleme",
  purchase: "Satın alma",
  sale: "Satış geliri",
  withdraw: "Para çekme",
  refund: "İade",
  admin: "Düzeltme",
};

export default async function Wallet({ searchParams }: { searchParams: Promise<{ odeme?: string }> }) {
  const user = await requireUser();
  const { odeme } = await searchParams;
  const [tx, wd, min, raw] = await Promise.all([
    db.select().from(walletTransactions).where(eq(walletTransactions.userId, user.id)).orderBy(desc(walletTransactions.createdAt)).limit(50),
    db.select().from(withdrawals).where(eq(withdrawals.userId, user.id)).orderBy(desc(withdrawals.createdAt)).limit(10),
    getNumber("market.minWithdrawUsd"),
    getSetting("wallet.topupProducts"),
  ]);
  let amounts: string[] = [];
  try {
    amounts = Object.keys(JSON.parse(raw)).sort((a, b) => Number(a) - Number(b));
  } catch {}
  return (
    <div className="space-y-6">
      <PageTitle description="Pazar yeri satışlarından kazandığın tutar. Pazarda alışverişte kullanabilir ya da çekebilirsin.">Bakiye</PageTitle>
      {odeme && <p className="rounded-lg border border-green-800 p-3 text-sm text-green-400">Ödeme alındı, bakiyen birkaç saniye içinde güncellenir.</p>}
      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Mevcut bakiye">
          <p className="text-4xl font-bold"><Money usd={Number(user.balanceUsd)} /></p>
          {amounts.length > 0 ? (
            <div className="mt-6 flex flex-wrap gap-2">
              {amounts.map((a) => (
                <ActionForm key={a} action={topup} submit={`+$${a} yükle`} className="" buttonClass="btn-mc-ghost">
                  <input type="hidden" name="amount" value={a} />
                </ActionForm>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted">Bakiye yükleme henüz açılmadı.</p>
          )}
        </Card>
        <Card title="Para çek">
          <ActionForm action={withdraw} submit="Talep oluştur">
            <Field label="Tutar (USD)" hint={`En az $${min}. Tutar talep anında bakiyenden ayrılır.`}>
              <Input name="amount" type="number" min={min} step="0.01" required />
            </Field>
            <Field label="Ödeme bilgisi" hint="Ad soyad + IBAN ya da PayPal e-postası. Şifreli saklanır.">
              <Textarea name="details" rows={2} required className="font-sans" />
            </Field>
          </ActionForm>
        </Card>
      </div>
      {wd.length > 0 && (
        <Card title="Para çekme talepleri">
          <Table head={["Tarih", "Tutar", "Durum", "Not"]}>
            {wd.map((w) => (
              <tr key={w.id}>
                <Td>{fmtDate(w.createdAt)}</Td>
                <Td>${w.amountUsd}</Td>
                <Td><Badge status={w.status === "pending" ? "pending" : w.status === "paid" ? "paid" : "cancelled"} /></Td>
                <Td className="text-muted">{w.adminNote ?? ""}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
      <Card title="Hareketler">
        {tx.length === 0 ? (
          <Empty>Henüz hareket yok.</Empty>
        ) : (
          <Table head={["Tarih", "Tür", "Açıklama", "Tutar"]}>
            {tx.map((t) => (
              <tr key={t.id}>
                <Td>{fmtDate(t.createdAt)}</Td>
                <Td>{KIND[t.kind] ?? t.kind}</Td>
                <Td className="text-muted">{t.note}</Td>
                <Td className={Number(t.amountUsd) >= 0 ? "text-green-400" : "text-red-400"}>
                  {Number(t.amountUsd) >= 0 ? "+" : ""}
                  {t.amountUsd}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
