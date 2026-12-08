import { desc, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Empty, fmtDate, PageTitle, StatTile, Table, Td } from "@/components/ui";
import { db } from "@/db";
import { abuseEvents, products, services, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { resolveAbuse, scanNow } from "./actions";

export const metadata = { title: "Güvenlik" };

const KIND: Record<string, string> = { cpu: "Yüksek CPU", disk: "Disk doldurma", miner: "Madenci dosyası" };

export default async function AbusePage() {
  await requirePermission("services.manage");
  const [rows, [open], s] = await Promise.all([
    db
      .select({ e: abuseEvents, status: services.status, product: products.name, email: users.email })
      .from(abuseEvents)
      .innerJoin(services, eq(abuseEvents.serviceId, services.id))
      .innerJoin(products, eq(services.productId, products.id))
      .innerJoin(users, eq(services.userId, users.id))
      .orderBy(desc(abuseEvents.createdAt))
      .limit(200),
    db.select({ n: sql<number>`count(*)` }).from(abuseEvents).where(isNull(abuseEvents.resolvedAt)),
    getSettings(["abuse.enabled", "abuse.autoSuspend", "abuse.cpuPercent", "abuse.cpuMinutes", "abuse.freeCpuMinutes", "abuse.diskLimitGb", "abuse.freeDiskLimitGb", "abuse.minerScan"]),
  ]);
  const on = (k: keyof typeof s) => s[k] === "true";
  return (
    <>
      <PageTitle
        description="Sürekli yüksek CPU (madencilik), disk doldurma ve madenci dosyaları otomatik izlenir."
        actions={<ActionForm action={scanNow} submit="Şimdi tara" className="" buttonClass="btn-mc" />}
      >
        Güvenlik
      </PageTitle>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile label="Açık uyarı" value={Number(open.n)} icon="alert" tone={Number(open.n) ? "red" : "emerald"} />
        <StatTile label="İzleme" value={on("abuse.enabled") ? "Açık" : "Kapalı"} icon="shield" tone={on("abuse.enabled") ? "emerald" : "gold"} hint={on("abuse.autoSuspend") ? "Otomatik askıya alma açık" : "Sadece uyarı"} />
        <StatTile label="CPU eşiği" value={`%${s["abuse.cpuPercent"]}`} icon="bolt" tone="gold" hint={`${s["abuse.cpuMinutes"]} dk (ücretsiz ${s["abuse.freeCpuMinutes"]} dk)`} />
        <StatTile label="Disk sınırı" value={`${s["abuse.freeDiskLimitGb"]} GB`} icon="box" tone="diamond" hint={`Ücretsiz · tümü: ${Number(s["abuse.diskLimitGb"]) ? s["abuse.diskLimitGb"] + " GB" : "kapalı"}`} />
      </div>
      <p className="mt-4 text-sm text-muted">
        Eşikleri <Link href="/admin/ayarlar" className="font-semibold text-accent hover:underline">Ayarlar → Kötüye kullanım izleme</Link> bölümünden değiştir. CPU ve disk 5 dakikada bir, dosya taraması saatte bir yapılır.
      </p>
      <div className="mt-6">
        <Card title="Tespitler" icon="alert">
          {rows.length === 0 ? (
            <Empty icon="shield">Henüz tespit yok.</Empty>
          ) : (
            <Table head={["Tarih", "Hizmet", "Tür", "Ayrıntı", "Durum", "İşlem"]}>
              {rows.map(({ e, status, product, email }) => (
                <tr key={e.id} className={e.resolvedAt ? "opacity-50" : ""}>
                  <Td className="whitespace-nowrap text-xs">{fmtDate(e.createdAt)}</Td>
                  <Td>
                    <Link href={`/panel/hizmet/${e.serviceId}`} className="font-semibold text-accent hover:underline">{product}</Link>
                    <p className="text-xs text-muted">{email}</p>
                  </Td>
                  <Td><span className="rounded-md bg-redstone/10 px-2 py-0.5 text-xs text-red-300 ring-1 ring-redstone/25">{KIND[e.kind]}</span></Td>
                  <Td className="max-w-xs text-xs">{e.detail}</Td>
                  <Td><Badge status={status} /></Td>
                  <Td>
                    {e.resolvedAt ? (
                      <span className="text-xs text-muted">Kapatıldı</span>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <ActionForm action={resolveAbuse} submit="Kapat" className="" buttonClass="btn-xs">
                          <input type="hidden" name="id" value={e.id} />
                        </ActionForm>
                        {status === "suspended" && (
                          <ActionForm action={resolveAbuse} submit="Kapat ve aç" className="" buttonClass="btn-xs btn-xs-ok" confirm="Hizmet askıdan çıkarılsın mı?">
                            <input type="hidden" name="id" value={e.id} />
                            <input type="hidden" name="unsuspend" value="1" />
                          </ActionForm>
                        )}
                        <ActionForm action={scanNow} submit="Yeniden tara" className="" buttonClass="btn-xs">
                          <input type="hidden" name="serviceId" value={e.serviceId} />
                        </ActionForm>
                      </div>
                    )}
                  </Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
