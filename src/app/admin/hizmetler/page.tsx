import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Alert, Badge, Input, PageTitle, Table, Td, fmtDate } from "@/components/ui";
import { db } from "@/db";
import { nodes, products, services, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { workerStatus } from "@/lib/queue";
import { extendService, provisionStuck, serviceAction } from "../actions";

const STATUSES = ["active", "pending", "provisioning", "suspended", "failed", "terminated"] as const;

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requirePermission("services.manage");
  const { status } = await searchParams;
  const st = STATUSES.find((s) => s === status);
  const rows = await db
    .select({ s: services, p: products, email: users.email, node: nodes.name })
    .from(services)
    .innerJoin(products, eq(services.productId, products.id))
    .innerJoin(users, eq(services.userId, users.id))
    .leftJoin(nodes, eq(services.nodeId, nodes.id))
    .where(st ? eq(services.status, st) : undefined)
    .orderBy(desc(services.createdAt))
    .limit(200);
  const worker = await workerStatus();
  const btn = "btn-xs";
  return (
    <>
      <PageTitle description="Tüm sunucular, botlar ve web hosting hesapları. Duruma göre filtreleyebilirsin.">Hizmetler</PageTitle>
      {!worker.ok && (
        <div className="mb-4">
          <Alert tone="red">
            <b>{worker.reason}</b> Siparişler kuyruğa alınıyor ama kurulmuyor, bu yüzden hizmetler &quot;Bekliyor&quot;da kalır
            {worker.waiting ? ` (kuyrukta ${worker.waiting} iş bekliyor)` : ""}. Sunucuda <code>docker compose ps</code> ile kontrol edip{" "}
            <code>docker compose up -d worker</code> ile başlat, hata için <code>docker compose logs --tail=100 worker</code>.
          </Alert>
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href="/admin/hizmetler" className="btn-xs">Tümü</Link>
        {STATUSES.map((s) => <Link key={s} href={`?status=${s}`} className="btn-xs !px-1.5"><Badge status={s} /></Link>)}
        <ActionForm action={provisionStuck} submit="Bekleyenlerin hepsini kur" confirm="Ödemesi alınmış ve onay beklemeyen tüm Bekliyor hizmetleri kurulsun mu?" buttonClass="btn-xs" className="ml-auto flex items-center gap-2" resetOnSuccess={false} />
      </div>
      <Table head={["Hizmet", "Müşteri", "Node", "Durum", "Vade", "İşlemler"]}>
        {rows.map(({ s, p, email, node }) => (
          <tr key={s.id}>
            <Td>
              <Link href={`/panel/hizmet/${s.id}`} className="font-semibold text-accent hover:underline">{p.name}</Link>
              <p className="text-xs text-muted">{s.domain ?? s.externalIdentifier ?? ""}</p>
            </Td>
            <Td className="text-xs">{email}</Td>
            <Td className="text-xs">{node ?? "-"}</Td>
            <Td>
              <Badge status={s.status} />
              {s.suspendReason && <p className="mt-1 max-w-48 text-xs text-muted">{s.suspendReason}</p>}
            </Td>
            <Td className="text-xs">
              {s.billingCycle ? (
                <ActionForm action={extendService} submit="Kaydet" className="flex gap-1" buttonClass={btn}>
                  <input type="hidden" name="serviceId" value={s.id} />
                  <Input type="date" name="nextDueAt" defaultValue={s.nextDueAt?.toISOString().slice(0, 10)} className="py-1 text-xs" />
                </ActionForm>
              ) : (
                `Son aktivite: ${fmtDate(s.lastActivityAt)}`
              )}
            </Td>
            <Td className="space-x-3 whitespace-nowrap">
              {["pending", "failed"].includes(s.status) && (
                <form action={serviceAction.bind(null, s.id, "provision")} className="inline"><button className={btn}>Kur</button></form>
              )}
              {s.status === "active" && (
                <form action={serviceAction.bind(null, s.id, "suspend")} className="inline"><button className={btn}>Askıya al</button></form>
              )}
              {s.status === "suspended" && (
                <form action={serviceAction.bind(null, s.id, "unsuspend")} className="inline"><button className={btn}>Aç</button></form>
              )}
              {s.status !== "terminated" && (
                <form action={serviceAction.bind(null, s.id, "terminate")} className="inline"><button className={btn + " text-red-400"}>Sil</button></form>
              )}
            </Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
