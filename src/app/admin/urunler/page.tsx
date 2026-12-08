import { asc } from "drizzle-orm";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Card, Field, Input, PageTitle, Select, Table, Td, Textarea } from "@/components/ui";
import { db } from "@/db";
import { products } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { formatUsd } from "@/lib/currency";
import { saveProduct } from "../actions";

const MC_EXAMPLE = { nestId: 1, eggId: 3, memory: 4096, cpu: 100, disk: 25600, databases: 1, backups: 2, popular: false };
const WEB_EXAMPLE = { servicePlan: "Default Domain", sites: 1, diskGb: 10 };
const BOT_EXAMPLE = { nestId: 5, eggId: 15, memory: 512, cpu: 50, disk: 2048, runtime: "Node.js" };
const AFK_EXAMPLE = { afkPlan: "plus", bots: 5, features: ["Hareket ve makro", "Proxy desteği"] };
const CAT: Record<string, string> = { minecraft: "Minecraft", web_hosting: "Web hosting", discord_bot: "Discord bot", afk: "AFK bot" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  await requirePermission("products.manage");
  const { edit } = await searchParams;
  const rows = await db.select().from(products).orderBy(asc(products.sortOrder));
  const current = edit ? rows.find((r) => r.id === edit) : undefined;
  const j = (v: unknown) => JSON.stringify(v, null, 2);
  return (
    <div className="space-y-6">
      <PageTitle description="Satıştaki paketler, fiyatları ve Polar ürün bağlantıları.">Ürünler</PageTitle>
      <Table head={["Ad", "Kısa ad", "Tür", "Aylık", "Görünür", ""]}>
        {rows.map((p) => (
          <tr key={p.id}>
            <Td>{p.name} {p.isFree && <span className="text-xs text-muted">(ücretsiz)</span>}</Td>
            <Td className="font-mono text-xs">{p.slug}</Td>
            <Td>{CAT[p.category] ?? p.category}</Td>
            <Td>{p.pricesUsd.monthly ? formatUsd(p.pricesUsd.monthly) : "-"}</Td>
            <Td>{p.visible ? "Evet" : "Hayır"}</Td>
            <Td><Link href={`?edit=${p.id}`} className="font-semibold text-link hover:underline">Düzenle</Link></Td>
          </tr>
        ))}
      </Table>
      <Card title={current ? `Düzenle: ${current.name}` : "Yeni ürün"} actions={current && <Link href="/admin/urunler" className="text-sm underline">Yeni ürün</Link>}>
        <ActionForm action={saveProduct} submit="Kaydet" key={current?.id ?? "new"}>
          <input type="hidden" name="id" value={current?.id ?? ""} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Tür">
              <Select name="category" defaultValue={current?.category ?? "minecraft"}>
                <option value="minecraft">Minecraft (Pterodactyl)</option>
                <option value="web_hosting">Web hosting (Plesk)</option>
                <option value="discord_bot">Discord bot (Pterodactyl, Node.js/Python egg)</option>
                <option value="afk">AFK bot planı (Hova AFK)</option>
              </Select>
            </Field>
            <Field label="Ad"><Input name="name" defaultValue={current?.name} required /></Field>
            <Field label="Kısa ad (URL)"><Input name="slug" defaultValue={current?.slug} placeholder="mc-demir" required /></Field>
            <Field label="Stok" hint="Boş = sınırsız"><Input name="stock" type="number" defaultValue={current?.stock ?? ""} /></Field>
            <Field label="Sıra"><Input name="sortOrder" type="number" defaultValue={current?.sortOrder ?? 0} /></Field>
          </div>
          <Field label="Açıklama"><Input name="description" defaultValue={current?.description ?? ""} /></Field>
          <div className="grid gap-4 lg:grid-cols-3">
            <Field label="Özellikler (JSON)" hint={`Minecraft: memory/disk MB, cpu %. Örnek: ${JSON.stringify(MC_EXAMPLE)} · Web: ${JSON.stringify(WEB_EXAMPLE)} · Discord bot: ${JSON.stringify(BOT_EXAMPLE)} · AFK: ${JSON.stringify(AFK_EXAMPLE)}`}>
              <Textarea name="specs" rows={10} defaultValue={j(current?.specs ?? MC_EXAMPLE)} className="text-xs" />
            </Field>
            <Field label="Fiyatlar USD (JSON)" hint='Dönemler: monthly, quarterly, yearly'>
              <Textarea name="pricesUsd" rows={10} defaultValue={j(current?.pricesUsd ?? { monthly: 4.99 })} className="text-xs" />
            </Field>
            <Field label="Polar ürün ID'leri (JSON)" hint="Her dönem için Polar'da oluşturduğunuz abonelik ürününün ID'si">
              <Textarea name="polarProductIds" rows={10} defaultValue={j(current?.polarProductIds ?? { monthly: "" })} className="text-xs" />
            </Field>
          </div>
          <div className="flex gap-6 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="visible" defaultChecked={current?.visible ?? true} /> Sitede görünür</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="isFree" defaultChecked={current?.isFree ?? false} /> Ücretsiz paket (hesap başına 1)</label>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
