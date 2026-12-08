import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Money } from "@/components/currency";
import { btnPrimary, Card, Empty, Field, fmtDate, Input, PageTitle, Select, Table, Td, Textarea } from "@/components/ui";
import { db } from "@/db";
import { marketItems, marketPurchases } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { fmtSize, MARKET_CATEGORIES } from "@/lib/market";
import { getNumber } from "@/lib/settings";

export const metadata = { title: "Pazar yeri satışlarım" };

const LABEL: Record<string, string> = { pending: "Onay bekliyor", approved: "Yayında", rejected: "Reddedildi", hidden: "Gizli" };

export default async function MySales({ searchParams }: { searchParams: Promise<{ ok?: string; hata?: string }> }) {
  const user = await requireUser();
  const { ok, hata } = await searchParams;
  const [mine, bought, maxMb, percent] = await Promise.all([
    db.select().from(marketItems).where(eq(marketItems.sellerId, user.id)).orderBy(desc(marketItems.createdAt)),
    db
      .select({ item: marketItems, at: marketPurchases.createdAt })
      .from(marketPurchases)
      .innerJoin(marketItems, eq(marketPurchases.itemId, marketItems.id))
      .where(eq(marketPurchases.buyerId, user.id))
      .orderBy(desc(marketPurchases.createdAt)),
    getNumber("market.maxFileMb"),
    getNumber("market.commissionPercent"),
  ]);
  return (
    <div className="space-y-6">
      <PageTitle description="Hazırladığın haritaları, eklenti ayarlarını ve skriptleri sat. Onaydan sonra pazarda yayınlanır." actions={<Link href="/panel/bakiye" className="btn-mc-ghost">Bakiye ve para çekme</Link>}>Pazar yeri</PageTitle>
      {ok && <p className="rounded-lg border border-green-800 p-3 text-sm text-green-400">{ok}</p>}
      {hata && <p className="rounded-lg border border-red-900 p-3 text-sm text-red-400">{hata}</p>}
      <Card title="Yeni ürün sat">
        <form action="/api/market/upload" method="post" encType="multipart/form-data" className="grid gap-4 md:grid-cols-2">
          <Field label="Başlık"><Input name="title" required minLength={4} maxLength={80} /></Field>
          <Field label="Kategori">
            <Select name="category" required>
              {Object.entries(MARKET_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <Field label="Fiyat (USD, 0 = ücretsiz)" hint={`Satış başına %${percent} platform komisyonu kesilir.`}>
            <Input name="price" type="number" min={0} max={500} step="0.01" defaultValue="0" required />
          </Field>
          <Field label="Dosya" hint={`En fazla ${maxMb || 100} MB. zip, jar, schem, yml, sk vb.`}>
            <Input name="file" type="file" required />
          </Field>
          <div className="md:col-span-2">
            <Field label="Açıklama"><Textarea name="description" rows={5} required minLength={20} className="font-sans" /></Field>
          </div>
          <div><button className={btnPrimary}>Onaya gönder</button></div>
        </form>
      </Card>
      <Card title="Ürünlerim">
        {mine.length === 0 ? (
          <Empty>Henüz ürün eklemedin.</Empty>
        ) : (
          <Table head={["Ürün", "Fiyat", "Satış", "Durum", "Dosya"]}>
            {mine.map((i) => (
              <tr key={i.id}>
                <Td>{i.status === "approved" ? <Link href={`/pazar/${i.slug}`} className="font-semibold text-accent hover:underline">{i.title}</Link> : i.title}</Td>
                <Td><Money usd={Number(i.priceUsd)} /></Td>
                <Td>{i.sales}</Td>
                <Td>{LABEL[i.status]}{i.rejectReason && <span className="block text-xs text-muted">{i.rejectReason}</span>}</Td>
                <Td><a href={`/api/market/${i.id}/download`} className="font-semibold text-accent hover:underline">{fmtSize(i.fileSize)}</a></Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="Satın aldıklarım">
        {bought.length === 0 ? (
          <Empty>Henüz bir şey almadın. <Link href="/pazar" className="font-semibold text-accent hover:underline">Pazar yerine göz at</Link>.</Empty>
        ) : (
          <Table head={["Ürün", "Tarih", ""]}>
            {bought.map(({ item, at }) => (
              <tr key={item.id}>
                <Td>{item.title}</Td>
                <Td>{fmtDate(at)}</Td>
                <Td><a href={`/api/market/${item.id}/download`} className="btn-xs">İndir</a></Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
