import { asc } from "drizzle-orm";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Icon } from "@/components/icons";
import { Card, Field, Input, PageTitle, Select, Textarea } from "@/components/ui";
import { db } from "@/db";
import { serverSoftware } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import * as ptero from "@/lib/providers/pterodactyl";
import { firstPtero } from "@/lib/server-panel";
import { FAMILIES, envToText } from "@/lib/software";
import { deleteSoftware, importEgg, saveSoftware } from "./actions";

export const metadata = { title: "Sunucu yazılımları" };


export default async function SoftwarePage({ searchParams }: { searchParams: Promise<{ edit?: string; yeni?: string }> }) {
  await requirePermission("products.manage");
  const { edit, yeni } = await searchParams;
  const rows = await db.select().from(serverSoftware).orderBy(asc(serverSoftware.category), asc(serverSoftware.sortOrder), asc(serverSoftware.name));
  const current = edit ? rows.find((r) => r.id === edit) : undefined;
  const showForm = !!current || !!yeni;

  // Pterodactyl'deki nest ve egg'ler (bağlantı varsa)
  const cfg = await firstPtero();
  let nests: ptero.EggGroup[] = [];
  let version: 1 | 2 | null = null;
  let pteroError: string | null = null;
  let eggInfo: Awaited<ReturnType<typeof ptero.getEgg>> | null = null;
  if (cfg) {
    try {
      version = await ptero.apiVersion(cfg);
      nests = await ptero.listEggGroups(cfg);
      if (current) eggInfo = await ptero.getEgg(cfg, current.nestId, current.eggId).catch(() => null);
    } catch (e) {
      pteroError = e instanceof Error ? e.message.slice(0, 200) : "Bağlantı hatası";
    }
  }
  const added = new Set(rows.map((r) => r.eggId));

  return (
    <div className="space-y-6">
      <PageTitle
        description="Müşterinin sunucu alırken seçtiği yazılımlar. Her biri Pterodactyl'deki bir egg'e bağlanır; sunucu seçilen egg ile kurulur."
        actions={
          <Link href="/admin/yazilimlar?yeni=1" className="btn-mc">
            <Icon name="plus" /> Elle ekle
          </Link>
        }
      >
        Sunucu yazılımları
      </PageTitle>

      {showForm && (
        <Card title={current ? `Düzenle: ${current.name}` : "Yeni yazılım"} icon="gear" actions={<Link href="/admin/yazilimlar" className="btn-xs">Kapat</Link>}>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <ActionForm action={saveSoftware} submit="Kaydet" key={current?.id ?? "new"} className="space-y-5" resetOnSuccess={false}>
              <input type="hidden" name="id" value={current?.id ?? ""} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Ad" hint="Müşterinin göreceği ad"><Input name="name" defaultValue={current?.name} placeholder="Paper" required /></Field>
                <Field label="Kısa ad" hint="Boş bırakırsan addan üretilir"><Input name="slug" defaultValue={current?.slug} placeholder="paper" /></Field>
                <Field label="Grup">
                  <Select name="family" defaultValue={current?.family ?? "java"}>
                    {Object.entries(FAMILIES).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Ürün türü">
                  <Select name="category" defaultValue={current?.category ?? "minecraft"}>
                    <option value="minecraft">Minecraft</option>
                    <option value="discord_bot">Discord bot</option>
                  </Select>
                </Field>
              </div>
              <Field label="Kısa açıklama" hint="Seçim kartında adın altında görünür">
                <Input name="description" defaultValue={current?.description ?? ""} placeholder="Eklenti desteği, yüksek performans" maxLength={160} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Nest ID" hint={version === 2 ? "Pterodactyl 2.x'te gerekmez" : "Pterodactyl 1.x için gerekli"}>
                  <Input name="nestId" type="number" min="0" defaultValue={current?.nestId || ""} placeholder={version === 2 ? "boş" : "1"} required={version === 1} />
                </Field>
                <Field label="Egg ID"><Input name="eggId" type="number" min="1" defaultValue={current?.eggId} placeholder="3" required /></Field>
                <Field label="Sıra"><Input name="sortOrder" type="number" defaultValue={current?.sortOrder ?? rows.length} /></Field>
              </div>
              <Field label="Docker image" hint="Boş = egg'in varsayılanı">
                <Input name="dockerImage" defaultValue={current?.dockerImage ?? ""} placeholder="ghcr.io/pterodactyl/yolks:java_21" list="sw-images" />
              </Field>
              {eggInfo?.docker_images && (
                <datalist id="sw-images">
                  {Object.values(eggInfo.docker_images).map((img) => (
                    <option key={img} value={img} />
                  ))}
                </datalist>
              )}
              <Field label="Başlangıç komutu" hint="Boş = egg'in varsayılanı. Değiştirmen genelde gerekmez.">
                <Input name="startup" defaultValue={current?.startup ?? ""} className="font-mono text-xs" />
              </Field>
              <Field label="Sürüm değişkeni" hint="Müşterinin seçtiği Minecraft sürümü bu egg değişkenine yazılır. Boş = sürüm seçtirilmez. AUTO yazarsan egg'den tahmin edilir.">
                {eggInfo ? (
                  <Select name="versionVariable" defaultValue={current?.versionVariable ?? ""}>
                    <option value="">Sürüm seçtirme</option>
                    {eggInfo.variables.map((v) => (
                      <option key={v.env_variable} value={v.env_variable}>{v.env_variable} ({v.name})</option>
                    ))}
                  </Select>
                ) : (
                  <Input name="versionVariable" defaultValue={current?.versionVariable ?? (current ? "" : "AUTO")} placeholder="MINECRAFT_VERSION" className="font-mono text-xs" />
                )}
              </Field>
              <Field label="Değişkenler" hint="Her satıra bir tane: DEĞİŞKEN=değer. Yazmadıkların egg varsayılanıyla kalır.">
                <Textarea
                  name="environment"
                  rows={4}
                  defaultValue={envToText(current?.environment ?? {})}
                  placeholder={"MINECRAFT_VERSION=latest\nBUILD_NUMBER=latest"}
                  className="font-mono text-xs"
                />
              </Field>
              <label className="flex items-center gap-2.5 text-sm">
                <input type="checkbox" name="enabled" defaultChecked={current?.enabled ?? true} className="accent-[#4fd1a1]" /> Müşteriye göster
              </label>
            </ActionForm>

            <aside className="space-y-3 rounded-2xl border border-border bg-panel p-5 text-sm">
              <p className="font-semibold">Egg bilgisi</p>
              {!cfg ? (
                <p className="text-muted">Pterodactyl bağlantısı eklenince egg değişkenleri burada görünür.</p>
              ) : !current ? (
                <p className="text-muted">Kaydettikten sonra bu egg&apos;in değişkenleri ve image seçenekleri burada listelenir. Kaydederken egg&apos;in varlığı kontrol edilir.</p>
              ) : !eggInfo ? (
                <p className="text-redstone">Egg {current.eggId} Pterodactyl&apos;de bulunamadı.</p>
              ) : (
                <>
                  <p className="text-muted">{eggInfo.name}</p>
                  <p className="break-all font-mono text-xs text-faint">{eggInfo.startup}</p>
                  <ul className="space-y-2 border-t border-border pt-3">
                    {eggInfo.variables.map((v) => (
                      <li key={v.env_variable}>
                        <p className="font-mono text-xs text-foreground">{v.env_variable}</p>
                        <p className="text-xs text-muted">
                          {v.name} · varsayılan: <span className="font-mono">{v.default_value || "boş"}</span>
                          {v.user_editable ? " · müşteri değiştirebilir" : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </aside>
          </div>
        </Card>
      )}

      <section className="card-mc p-3">
        {rows.length === 0 ? (
          <p className="p-6 text-center text-[15px] text-muted">
            Henüz yazılım yok. Aşağıdan Pterodactyl&apos;deki egg&apos;leri tek tıkla ekleyebilir ya da &quot;Elle ekle&quot; ile nest ve egg ID girebilirsin.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {rows.map((r) => (
              <li key={r.id} className="row-item">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-surface-2 text-xs font-semibold text-muted">
                  {r.name.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">
                    {r.name} {!r.enabled && <span className="ml-1 text-xs font-normal text-faint">kapalı</span>}
                  </p>
                  <p className="truncate text-[13px] text-muted">
                    {FAMILIES[r.family] ?? r.family} · {r.category === "minecraft" ? "Minecraft" : "Discord bot"}
                    {Object.keys(r.environment).length > 0 && ` · ${Object.keys(r.environment).length} değişken`}
                    {r.versionVariable ? ` · sürüm: ${r.versionVariable}` : " · sürüm seçimi yok"}
                  </p>
                </div>
                <span className="hidden font-mono text-[13px] text-muted sm:block">
                  {r.nestId ? `nest ${r.nestId} · ` : ""}egg {r.eggId}
                </span>
                <Link href={`?edit=${r.id}`} className="btn-xs">Düzenle</Link>
                <ActionForm
                  action={deleteSoftware}
                  submit="Sil"
                  buttonClass="btn-xs btn-xs-bad"
                  className="flex items-center gap-2"
                  confirm={`${r.name} silinsin mi?`}
                >
                  <input type="hidden" name="id" value={r.id} />
                </ActionForm>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Card
        title="Pterodactyl'den ekle"
        icon="plug"
        description={`Panelindeki egg'ler${version ? ` (Pterodactyl ${version === 2 ? "2.x, etiketlere göre" : "1.x, nest'lere göre"})` : ""}. Eklemek istediğine tıkla; ID'ler otomatik gelir.`}
      >
        {!cfg ? (
          <p className="text-[15px] text-muted">
            Önce <Link href="/admin/saglayicilar" className="text-link hover:underline">Bağlantılar</Link> sayfasından Pterodactyl panelini ekle.
          </p>
        ) : pteroError ? (
          <p className="text-[15px] text-redstone">Egg listesi alınamadı: {pteroError}</p>
        ) : (
          <div className="space-y-5">
            {nests.map((n) => (
              <div key={n.id}>
                <p className="mb-2 text-sm font-semibold">
                  {n.name} {version === 1 && <span className="font-normal text-faint">· nest {n.id}</span>}
                </p>
                <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {n.eggs.map((e) => (
                    <li key={e.id} className="flex items-center gap-3 rounded-2xl border border-border bg-panel px-4 py-2.5">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium">{e.name}</span>
                        <span className="text-xs text-faint">egg {e.id}</span>
                      </span>
                      {added.has(e.id) ? (
                        <span className="text-xs text-accent">Ekli</span>
                      ) : (
                        <ActionForm action={importEgg} submit="Ekle" buttonClass="btn-xs btn-xs-ok" className="flex items-center gap-2">
                          <input type="hidden" name="nestId" value={n.id} />
                          <input type="hidden" name="eggId" value={e.id} />
                          <input type="hidden" name="name" value={e.name} />
                          <input type="hidden" name="category" value={/bot|node|python|discord/i.test(n.name) ? "discord_bot" : "minecraft"} />
                        </ActionForm>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        <p className="mt-5 text-sm text-muted">
          Spigot, Purpur, Fabric ya da Bedrock listede yoksa önce egg&apos;i Pterodactyl paneline içe aktar, sonra bu sayfayı yenile.
        </p>
      </Card>
    </div>
  );
}
