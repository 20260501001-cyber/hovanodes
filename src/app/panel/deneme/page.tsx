import { and, asc, eq } from "drizzle-orm";
import { ActionForm } from "@/components/action-form";
import { SubdomainInput } from "@/components/subdomain-input";
import { Card, Field, PageTitle, Select } from "@/components/ui";
import { db } from "@/db";
import { products } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { subdomainDomain } from "@/lib/cloudflare";
import { getBool, getNumber } from "@/lib/settings";
import { startTrial } from "../actions";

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
  return (
    <>
      <PageTitle>Premium deneme</PageTitle>
      <Card>
        {!enabled ? (
          <p className="text-sm text-muted">Premium deneme şu an kapalı.</p>
        ) : (
          <ActionForm action={startTrial} submit={`${hours} saatlik denemeyi başlat`}>
            <p className="text-sm text-muted">
              Dilediğin üst paketi kart bilgisi vermeden {hours} saat boyunca ücretsiz dene. Süre bitince deneme sunucusu silinir. Deneme hakkı {cooldown} günde bir yenilenir.
            </p>
            <Field label="Paket">
              <Select name="slug">
                {rows.map((p) => {
                  const s = p.specs as { memory?: number };
                  return <option key={p.id} value={p.slug}>{p.name}{s.memory ? ` (${s.memory / 1024} GB RAM)` : ""}</option>;
                })}
              </Select>
            </Field>
            {domain && (
              <Field label="Bağlantı adresi (isteğe bağlı)">
                <SubdomainInput domain={domain} />
              </Field>
            )}
          </ActionForm>
        )}
      </Card>
    </>
  );
}
