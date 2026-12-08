import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { resendVerify } from "@/app/(auth)/actions";
import { ActionForm } from "@/components/action-form";
import { Badge, Empty, fmtDate, PageTitle, Table, Td, btnGhost, btnPrimary } from "@/components/ui";
import { db } from "@/db";
import { announcements, products, services } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export default async function PanelHome() {
  const user = await requireUser();
  const rows = await db
    .select({ s: services, p: products })
    .from(services)
    .innerJoin(products, eq(services.productId, products.id))
    .where(eq(services.userId, user.id))
    .orderBy(desc(services.createdAt));
  const visible = rows.filter((r) => r.s.status !== "terminated");
  const news = await db
    .select()
    .from(announcements)
    .where(eq(announcements.published, true))
    .orderBy(desc(announcements.createdAt))
    .limit(3);

  return (
    <>
      <PageTitle actions={<Link href="/#minecraft" className={btnPrimary}>Yeni sunucu</Link>}>Hizmetlerim</PageTitle>
      {!user.emailVerifiedAt && (
        <div className="mb-6 rounded-2xl border border-amber-800 bg-amber-950/30 p-4 text-sm">
          <p>E-posta adresiniz onaylanmadı. Ücretsiz sunucu için onay gerekli.</p>
          <ActionForm action={resendVerify} submit="Onay e-postasını tekrar gönder" className="mt-3 space-y-2" buttonClass={btnGhost} />
        </div>
      )}
      {news.map((a) => (
        <div key={a.id} className="mb-4 rounded-2xl border border-border bg-surface p-4 text-sm">
          <p className="font-medium">{a.title}</p>
          <p className="mt-1 whitespace-pre-wrap text-muted">{a.body}</p>
        </div>
      ))}
      {visible.length === 0 ? (
        <Empty>
          Henüz hizmetiniz yok. <Link href="/panel/ucretsiz" className="underline">Ücretsiz Minecraft sunucunuzu alın</Link>.
        </Empty>
      ) : (
        <Table head={["Hizmet", "Durum", "Yenileme", ""]}>
          {visible.map(({ s, p }) => (
            <tr key={s.id}>
              <Td>
                <p className="font-medium">{p.name}</p>
                <p className="text-xs text-muted">{s.domain ?? (p.isFree ? "Ücretsiz" : p.category === "minecraft" ? "Minecraft" : "Web hosting")}</p>
              </Td>
              <Td><Badge status={s.status} /></Td>
              <Td>{p.isFree ? "-" : fmtDate(s.nextDueAt)}</Td>
              <Td className="text-right">
                <Link href={`/panel/hizmet/${s.id}`} className="underline">Yönet</Link>
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
