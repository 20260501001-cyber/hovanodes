import { asc } from "drizzle-orm";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Icon } from "@/components/icons";
import { Card, Field, Input, PageTitle, Select, Textarea, btnGhost } from "@/components/ui";
import { db } from "@/db";
import { products, serverSoftware } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { CYCLES, formatUsd, type Cycle } from "@/lib/currency";
import { hasSetting } from "@/lib/settings";
import { polarOrganization } from "@/lib/polar";
import { polarAllowMultiple, saveProduct, syncPolarProducts } from "../actions";

const EXAMPLES: Record<string, object> = {
  web_hosting: { servicePlan: "Default Domain", sites: 1, diskGb: 10 },
  discord_bot: { runtime: "Node.js" },
  afk: { afkPlan: "plus", bots: 5, features: ["Hareket ve makro", "Proxy desteği"] },
};
const FORM_KEYS = ["memory", "disk", "cpu", "databases", "backups", "allocations", "popular", "software", "defaultSoftware"];
const extraSpecs = (specs: Record<string, unknown>) => Object.fromEntries(Object.entries(specs).filter(([k]) => !FORM_KEYS.includes(k)));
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
  // Çoklu abonelik kapalıysa ikinci sunucu alımı Polar'da "You already have an active subscription" hatası verir.
  const multiOff = polarReady
    ? await polarOrganization()
        .then((o) => o?.subscription_settings?.allow_multiple_subscriptions === false)
        .catch(() => false)
    : false;
  const cycles = Object.keys(CYCLES) as Cycle[];
  const softwareRows = await db.select().from(serverSoftware).orderBy(asc(serverSoftware.category), asc(serverSoftware.sortOrder));
  const sp = (current?.specs ?? {}) as { memory?: number; disk?: number; cpu?: number; databases?: number; backups?: number; allocations?: number; popular?: boolean; software?: string[]; defaultSoftware?: string };
  const chosenSw = new Set(sp.software ?? []);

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
        <div className="card-mc flex items-center gap-4 p-5 text-[14px]">
          <Icon name="alert" className="h-5 w-5 shrink-0 text-gold" />
          <p className="flex-1 text-muted">Polar erişim anahtarı girilmemiş. Ürünleri Polar&apos;a otomatik göndermek için önce Ayarlar &gt; Polar ödeme bölümünü doldur.</p>
          <Link href="/admin/ayarlar" className="btn-xs">Ayarlara git</Link>
        </div>
      )}

      {multiOff && (
        <div className="card-mc flex flex-wrap items-center gap-4 p-5 text-[14px]">
          <Icon name="alert" className="h-5 w-5 shrink-0 text-redstone" />
          <p className="min-w-0 flex-1 text-muted">
            <span className="font-semibold text-foreground">Polar&apos;da çoklu abonelik kapalı.</span> Bir müşteri ikinci sunucusunu alırken &quot;You already have an active subscription&quot; hatası alır.
            Polar panelinde Settings &gt; Subscriptions &gt; Allow multiple subscriptions açılmalı.
          </p>
          <ActionForm action={polarAllowMultiple} submit="Şimdi aç" buttonClass="btn-xs btn-xs-ok" className="flex items-center gap-2" />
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
                        <span className="text-[12px] font-semibold text-accent">Polar&apos;da var</span>
                      ) : (
                        <span className="text-[12px] text-faint">Polar&apos;da yok</span>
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

            <div className="rounded-2xl border border-border bg-panel p-5">
              <p className="text-sm font-semibold">Sunucu kaynakları</p>
              <p className="mt-1 text-xs text-muted">Minecraft ve Discord bot paketleri için Pterodactyl limitleri. Web hosting ve AFK paketlerinde boş bırak.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
                <Field label="RAM (GB)"><Input name="res_memory" type="number" step="0.5" min="0" defaultValue={sp.memory ? sp.memory / 1024 : ""} placeholder="4" /></Field>
                <Field label="Disk (GB)"><Input name="res_disk" type="number" step="1" min="0" defaultValue={sp.disk ? sp.disk / 1024 : ""} placeholder="25" /></Field>
                <Field label="CPU (%)"><Input name="res_cpu" type="number" min="0" defaultValue={sp.cpu ?? ""} placeholder="100" /></Field>
                <Field label="Veritabanı"><Input name="res_databases" type="number" min="0" defaultValue={sp.databases ?? ""} placeholder="1" /></Field>
                <Field label="Yedek"><Input name="res_backups" type="number" min="0" defaultValue={sp.backups ?? ""} placeholder="2" /></Field>
                <Field label="Port"><Input name="res_allocations" type="number" min="0" defaultValue={sp.allocations ?? ""} placeholder="1" /></Field>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-panel p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">Seçilebilir yazılımlar</p>
                <Link href="/admin/yazilimlar" className="text-xs text-accent hover:underline">Yazılımları yönet</Link>
              </div>
              <p className="mt-1 text-xs text-muted">Müşteri sipariş verirken bunlardan birini seçer. Hiçbirini işaretlemezsen bu türdeki tüm açık yazılımlar sunulur.</p>
              {softwareRows.length === 0 ? (
                <p className="mt-3 text-sm text-gold">Henüz yazılım eklenmemiş. Önce Sunucu yazılımları sayfasından Pterodactyl egg&apos;lerini ekle.</p>
              ) : (
                <>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                    {softwareRows.map((w) => (
                      <label key={w.id} className="flex items-center gap-2.5 rounded-xl border border-border px-3 py-2 text-sm has-[:checked]:border-accent">
                        <input type="checkbox" name="software" value={w.id} defaultChecked={chosenSw.has(w.id)} className="accent-[#4fd1a1]" />
                        <span className="min-w-0 flex-1 truncate">{w.name}</span>
                        <span className="text-[12px] text-faint">{w.category === "minecraft" ? "MC" : "Bot"}{!w.enabled && " · kapalı"}</span>
                      </label>
                    ))}
                  </div>
                  <div className="mt-4 max-w-xs">
                    <Field label="Varsayılan seçili yazılım">
                      <Select name="defaultSoftware" defaultValue={sp.defaultSoftware ?? ""}>
                        <option value="">İlk sıradaki</option>
                        {softwareRows.map((w) => (
                          <option key={w.id} value={w.id}>{w.name}</option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                </>
              )}
            </div>

            <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
              <Field label="Ek özellikler (JSON, isteğe bağlı)" hint="Web hosting için servicePlan, AFK için afkPlan gibi türe özel alanlar. Minecraft için genelde boş kalır.">
                <Textarea name="specs" rows={6} defaultValue={JSON.stringify(extraSpecs(current?.specs ?? {}), null, 2)} className="font-mono text-xs" />
              </Field>
              <div className="space-y-4">
                <Field label="Stok" hint="Boş = sınırsız"><Input name="stock" type="number" defaultValue={current?.stock ?? ""} /></Field>
                <div className="space-y-2.5 rounded-2xl border border-border bg-panel p-4 text-sm">
                  <label className="flex items-center gap-2.5"><input type="checkbox" name="visible" defaultChecked={current?.visible ?? true} className="accent-[#4fd1a1]" /> Sitede görünür</label>
                  <label className="flex items-center gap-2.5"><input type="checkbox" name="popular" defaultChecked={sp.popular ?? false} className="accent-[#4fd1a1]" /> Ana sayfada öne çıkar</label>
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
            <p className="text-xs text-muted">Ek özellik örnekleri: {Object.entries(EXAMPLES).map(([k, v]) => `${CAT[k][0]}: ${JSON.stringify(v)}`).join(" · ")}</p>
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
                <span className={thumb + " h-9 w-9 shrink-0 rounded-lg"} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold">
                    {p.name} {!p.visible && <span className="ml-1 text-xs font-normal text-faint">gizli</span>}
                  </p>
                  <p className="truncate text-[13px] text-muted">
                    {label} · <span className="font-mono">{p.slug}</span>
                  </p>
                </div>
                <span className="hidden w-28 text-right text-[14px] font-semibold tabular-nums sm:block">
                  {p.isFree ? "Ücretsiz" : p.pricesUsd.monthly ? `${formatUsd(p.pricesUsd.monthly)} /ay` : "-"}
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
