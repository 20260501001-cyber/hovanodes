import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { Badge, Empty, fmtDate, PageTitle, btnPrimary } from "@/components/ui";
import { db } from "@/db";
import { tickets } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getSetting } from "@/lib/settings";

export const metadata = { title: "Destek talepleri" };

const DEPT: Record<string, string> = { genel: "Genel", teknik: "Teknik", fatura: "Fatura" };

export default async function TicketsPage() {
  const user = await requireUser();
  const rows = await db.select().from(tickets).where(eq(tickets.userId, user.id)).orderBy(desc(tickets.updatedAt));
  const discord = await getSetting("site.discordInvite");
  const open = rows.filter((t) => t.status !== "closed").length;
  return (
    <>
      <PageTitle
        description="Teknik sorunlar, faturalar ve diğer her konu için ekibimize buradan yazabilirsin."
        actions={<Link href="/panel/destek/yeni" className={btnPrimary}><Icon name="plus" /> Yeni talep</Link>}
      >
        Destek talepleri
      </PageTitle>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="card-mc p-3">
          <div className="flex items-center justify-between px-3 pb-3 pt-2">
            <p className="text-[16px] font-semibold">Taleplerim</p>
            <span className="text-sm text-muted">{open} açık · {rows.length} toplam</span>
          </div>
          {rows.length === 0 ? (
            <Empty icon="headset">Henüz destek talebin yok. Bir sorun yaşarsan yeni talep açman yeterli.</Empty>
          ) : (
            <ul className="space-y-1.5">
              {rows.map((t) => (
                <li key={t.id}>
                  <Link href={`/panel/destek/${t.id}`} className="row-item">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted">
                      <Icon name="ticket" className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">{t.subject}</span>
                      <span className="block truncate text-[13px] text-muted">
                        {DEPT[t.department] ?? "Genel"} · son güncelleme {fmtDate(t.updatedAt)}
                      </span>
                    </span>
                    <Badge status={t.status} />
                    <Icon name="chevron" className="h-4 w-4 -rotate-90 text-faint" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="space-y-4">
          <div className="card-mc p-6 text-[14px]">
            <p className="font-semibold">Yanıt süresi</p>
            <p className="mt-1.5 leading-relaxed text-muted">Talepleri geliş sırasına göre yanıtlıyoruz. Yanıt geldiğinde e-posta ve panel bildirimi alırsın.</p>
          </div>
          {discord && (
            <a href={discord} target="_blank" rel="noreferrer" className="card-mc flex items-center gap-3.5 p-6 transition hover:border-border-2">
              <span className="thumb-bot relative h-9 w-9 shrink-0 rounded-lg">
                <Icon name="users" className="absolute inset-0 m-auto h-5 w-5 text-white/90" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Discord topluluğu</span>
                <span className="block text-sm text-muted">Hızlı sorular için</span>
              </span>
              <Icon name="external" className="text-muted" />
            </a>
          )}
        </aside>
      </div>
    </>
  );
}
