import { and, asc, eq } from "drizzle-orm";
import { ActionForm } from "@/components/action-form";
import { InfoList } from "@/components/info-list";
import { SubdomainInput } from "@/components/subdomain-input";
import { Card, Empty, Field, PageTitle } from "@/components/ui";
import { db } from "@/db";
import { products } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { subdomainDomain } from "@/lib/cloudflare";
import { getBool, getNumber } from "@/lib/settings";
import { startTrial } from "../actions";
import { SoftwarePicker } from "@/components/software-picker";
import { EulaCheckbox } from "@/components/eula-checkbox";
import { javaVersions } from "@/lib/mc-versions";
import { softwareFor } from "@/lib/software";

export const metadata = { title: "Premium deneme" };

export default async function TrialPage() {
  await requireUser();
  const enabled = await getBool("trial.enabled");
  const hours = (await getNumber("trial.hours")) || 3;
  const cooldown = await getNumber("trial.cooldownDays");
  const domain = await subdomainDomain();
  const rows = await db
    .select()
    .from(products)
    .where(and(eq(products.category, "minecraft"), eq(products.isFree, false), eq(products.visible, true)))
    .orderBy(asc(products.sortOrder));
  const software = await softwareFor({ category: "minecraft", specs: {} });
  const versions = software.some((s) => s.versionVariable) ? await javaVersions() : [];

  return (
    <>
      <PageTitle description={`Satın almadan önce istediğin paketi ${hours} saat boyunca, kart bilgisi vermeden dene.`}>Premium deneme</PageTitle>
      {!enabled || rows.length === 0 ? (
        <Empty icon="bolt">Premium deneme şu an kapalı.</Empty>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <Card title="Paketini seç" icon="server">
            <ActionForm action={startTrial} submit={`${hours} saatlik denemeyi başlat`} buttonClass="btn-mc !py-3" className="space-y-6">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {rows.map((p, i) => {
                  const s = p.specs as { memory?: number; cpu?: number; disk?: number };
                  return (
                    <label
                      key={p.id}
                      className="cursor-pointer rounded-2xl border border-border bg-panel p-4 transition hover:border-border-2 has-[:checked]:border-accent has-[:checked]:bg-accent/[0.06]"
                    >
                      <input type="radio" name="slug" value={p.slug} defaultChecked={i === 0} className="sr-only" />
                      <span className="flex items-center gap-3">
                        <span className="thumb-grass h-9 w-9 shrink-0 rounded-xl" />
                        <span className="text-[15px] font-semibold">{p.name}</span>
                      </span>
                      <span className="mt-3 block text-sm text-muted">
                        {s.memory ? `${s.memory / 1024} GB RAM` : ""}
                        {s.cpu ? ` · %${s.cpu} CPU` : ""}
                        {s.disk ? ` · ${s.disk / 1024} GB disk` : ""}
                      </span>
                    </label>
                  );
                })}
              </div>
              <SoftwarePicker versions={versions} list={software.map(({ id, name, family, description, versionVariable }) => ({ id, name, family, description, versionVariable }))} defaultId={software[0]?.id ?? null} />
              {domain && (
                <Field label="Bağlantı adresi (isteğe bağlı)">
                  <SubdomainInput domain={domain} />
                </Field>
              )}
              <EulaCheckbox />
            </ActionForm>
          </Card>
          <Card title="Nasıl çalışır" icon="help">
            <InfoList
              items={[
                ["bolt", "Hemen kurulur", "Seçtiğin paket birkaç saniye içinde hazır olur, tüm panel özellikleri açıktır."],
                ["calendar", `${hours} saat sürer`, "Süre dolunca deneme sunucusu ve dosyaları otomatik olarak silinir."],
                ["gift", "Ücret alınmaz", `Kart bilgisi istemeyiz. Deneme hakkın ${cooldown || 3} günde bir yenilenir.`],
                ["download", "Dosyalarını koru", "Beğenirsen süre bitmeden yedek al ya da dosyalarını indir, aynı paketi satın alıp yükle."],
              ]}
            />
          </Card>
        </div>
      )}
    </>
  );
}
