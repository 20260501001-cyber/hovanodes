import { asc } from "drizzle-orm";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Icon } from "@/components/icons";
import { Card, Field, Input, PageTitle, Select, Textarea, btnGhost } from "@/components/ui";
import { db } from "@/db";
import { products } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { CYCLES, formatUsd, type Cycle } from "@/lib/currency";
import { hasSetting } from "@/lib/settings";
import { saveProduct, syncPolarProducts } from "../actions";

const EXAMPLES: Record<string, object> = {
  minecraft: { nestId: 1, eggId: 3, memory: 4096, cpu: 100, disk: 25600, databases: 1, backups: 2, popular: false },
  web_hosting: { servicePlan: "Default Domain", sites: 1, diskGb: 10 },
  discord_bot: { nestId: 5, eggId: 15, memory: 512, cpu: 50, disk: 2048, runtime: "Node.js" },
  afk: { afkPlan: "plus", bots: 5, features: ["Hareket ve makro", "Proxy desteği"] },
};
const CAT: Record<string, [string, string]> = {
  minecraft: ["Minecraft", "thumb-grass"],
  web_hosting: ["Web hosting", "thumb-web"],
  discord_bot: ["Discord bot", "thumb-bot"],
  afk: ["AFK bot", "thumb-afk"],
};

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ edit?: string; yeni?: string }> }) {
  await requirePermission("products.manage");
  const { edit, yeni } = await searchParams;
  const rows = await db.select().from(products).orderBy(asc(products.sortOrder));
  const current = edit ? rows.find((r) => r.id === edit) : undefined;
  const showForm = !!current || !!yeni;
  const polarReady = await hasSetting("polar.accessToken");
  const cycles = Object.keys(CYCLES) as Cycle[];

  return (
    <div className="space-y-6">
      <PageTitle
        description="Satıştaki paketler. Fiyatı girip kaydettiğinde Polar'daki abonelik ürünleri otomatik oluşturulur ya da güncellenir."
        actions={
          <>
            {polarReady && (
              <ActionForm action={syncPolarProducts} submit="Tümünü Polar'a gönder" buttonClass={btnGhost} className="flex items-center gap-2" resetOnSuccess={false} />
            )}
            <Link href="/admin/urunler?yeni=1" className="btn-mc"><Icon name="plus" /> Yeni ürün</Link>
          </>
        }
      >
        Ürünler
      </PageTitle>

      {!polarReady && (
        <div className="card-mc flex items-center gap-4 p-5 text-[15px]">
          <Icon name="alert" className="h-5 w-5 shrink-0 text-gold" />
          <p className="flex-1 text-muted">Polar erişim anahtarı girilmemiş. Ürünleri Polar&apos;a otomatik göndermek için önce Ayarlar &gt; Polar ödeme bölümünü doldur.</p>
          <Link href="/admin/ayarlar" className="btn-xs">Ayarlara git</Link>
        </div>
      )}

      {showForm && (
        <Card title={current ? `Düzenle: ${current.name}` : "Yeni ürün"} icon="box" actions={<Link href="/admin/urunler" className="btn-xs">Kapat</Link>}>
          <ActionForm action={saveProduct} submit="Kaydet" key={current?.id ?? "new"} className="space-y-6" resetOnSuccess={false}>
            <input type="hidden" name="id" value={current?.id ?? ""} />
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Field label="Tür">
                <Select name="category" defaultValue={current?.category ?? "minecraft"}>
                  <option value="minecraft">Minecraft (Pterodactyl)</option>
                  <option value="discord_bot">Discord bot (Pterodactyl)</option>
                  <option value="web_hosting">Web hosting (Plesk)</option>
                  <option value="afk">AFK bot planı</option>
                </Select>
              </Field>
              <Field label="Ad"><Input name="name" defaultValue={current?.name} placeholder="Demir" required /></Field>
              <Field label="Kısa ad (adres)" hint="Küçük harf, rakam ve tire"><Input name="slug" defaultValue={current?.slug} placeholder="mc-demir" required /></Field>
              <Field label="Sıra" hint="Küçük olan önce gösterilir"><Input name="sortOrder" type="number" defaultValue={current?.sortOrder ?? rows.length} /></Field>
            </div>
            <Field label="Açıklama" hint="Sipariş sayfasında ve Polar ödeme sayfasında görünür"><Input name="description" defaultValue={current?.description ?? ""} /></Field>

            <div>
              <p className="text-sm font-medium text-foreground/90">Fiyatlar (USD)</p>
              <p className="mt-1 text-xs text-muted">Boş bıraktığın dönem satılmaz. Her dönem için Polar&apos;da ayrı bir abonelik ürünü açılır.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {cycles.map((c) => (
                  <label key={c} className="block rounded-2xl border border-border bg-panel p-4">
                    <span className="flex items-center justify-between text-sm font-semibold">
                      {CYCLES[c].label}
                      {current?.polarProductIds?.[c] ? (
                        <span className="text-[11px] font-semibold text-accent">Polar&apos;da var</span>
                      ) : (
                        <span className="text-[11px] text-faint">Polar&apos;da yok</span>
                      )}
                    </span>
                    <span className="mt-2 flex items-center gap-2">
                      <span className="text-muted">$</span>
                      <Input name={"price_" + c} type="number" step="0.01" min="0" defaultValue={current?.pricesUsd?.[c] ?? ""} placeholder="0.00" />
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
              <Field label="Teknik özellikler (JSON)" hint="Minecraft ve bot: memory/disk MB, cpu %, Pterodactyl nestId/eggId. popular: true ise ana sayfada vurgulanır.">
                <Textarea name="specs" rows={9} defaultValue={JSON.stringify(current?.specs ?? EXAMPLES.minecraft, null, 2)} className="text-xs" />
              </Field>
              <div className="space-y-4">
                <Field label="Stok" hint="Boş = sınırsız"><Input name="stock" type="number" defaultValue={current?.stock ?? ""} /></Field>
                <div className="space-y-2.5 rounded-2xl border border-border bg-panel p-4 text-sm">
                  <label className="flex items-center gap-2.5"><input type="checkbox" name="visible" defaultChecked={current?.visible ?? true} className="accent-[#4fd1a1]" /> Sitede görünür</label>
                  <label className="flex items-center gap-2.5"><input type="checkbox" name="isFree" defaultChecked={current?.isFree ?? false} className="accent-[#4fd1a1]" /> Ücretsiz paket (hesap başına 1)</label>
                  <label className="flex items-center gap-2.5"><input type="checkbox" name="syncPolar" defaultChecked={polarReady} disabled={!polarReady} className="accent-[#4fd1a1]" /> Kaydedince Polar&apos;a da gönder</label>
                </div>
                <details className="rounded-2xl border border-border bg-panel p-4 text-sm">
                  <summary className="cursor-pointer text-muted">Polar ürün ID&apos;leri (elle düzenleme)</summary>
                  <Textarea name="polarProductIds" rows={5} defaultValue={JSON.stringify(current?.polarProductIds ?? {}, null, 2)} className="mt-3 text-xs" />
                  <p className="mt-2 text-xs text-muted">Normalde dokunmana gerek yok; Polar&apos;a gönderince otomatik dolar.</p>
                </details>
              </div>
            </div>
            <p className="text-xs text-muted">Örnek özellikler: {Object.entries(EXAMPLES).map(([k, v]) => `${CAT[k][0]}: ${JSON.stringify(v)}`).join(" · ")}</p>
          </ActionForm>
        </Card>
      )}

      <section className="card-mc p-3">
        <ul className="space-y-1.5">
          {rows.map((p) => {
            const [label, thumb] = CAT[p.category] ?? [p.category, "bg-surface-2"];
            const priced = cycles.filter((c) => p.pricesUsd[c]);
            const synced = priced.filter((c) => p.polarProductIds?.[c]).length;
            return (
              <li key={p.id} className="row-item">
                <span className={thumb + " h-11 w-11 shrink-0 rounded-xl"} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">
                    {p.name} {!p.visible && <span className="ml-1 text-xs font-normal text-faint">gizli</span>}
                  </p>
                  <p className="truncate text-[13px] text-muted">
                    {label} · <span className="font-mono">{p.slug}</span>
                  </p>
                </div>
                <span className="hidden w-28 text-right text-[15px] font-semibold tabular-nums sm:block">
                  {p.isFree ? "Ücretsiz" : p.pricesUsd.monthly ? `${formatUsd(p.pricesUsd.monthly)}/ay` : "-"}
                </span>
                <span className="hidden w-32 text-right text-[13px] md:block">
                  {p.isFree ? (
                    <span className="text-faint">Polar gerekmez</span>
                  ) : synced === priced.length && priced.length ? (
                    <span className="text-accent">Polar ile eşleşik</span>
                  ) : (
                    <span className="text-gold">Polar&apos;da eksik ({synced}/{priced.length})</span>
                  )}
                </span>
                {polarReady && !p.isFree && (
                  <ActionForm action={syncPolarProducts} submit="Polar'a gönder" buttonClass="btn-xs" className="flex items-center gap-2" resetOnSuccess={false}>
                    <input type="hidden" name="id" value={p.id} />
                  </ActionForm>
                )}
                <Link href={`?edit=${p.id}`} className="btn-xs">Düzenle</Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
