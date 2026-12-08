import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { logout } from "@/app/(auth)/actions";
import { AppShell, type NavGroup, type Notice, type OpsStatus } from "@/components/app-shell";
import { db } from "@/db";
import { announcements, invoices, products, services, tickets } from "@/db/schema";
import { can, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Müşteri paneli", robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [mine, unpaid, answered, news] = await Promise.all([
    db
      .select({ id: services.id, status: services.status, sleeping: services.sleeping, name: products.name })
      .from(services)
      .innerJoin(products, eq(services.productId, products.id))
      .where(and(eq(services.userId, user.id), ne(services.status, "terminated"))),
    db.select({ id: invoices.id, number: invoices.number }).from(invoices).where(and(eq(invoices.userId, user.id), eq(invoices.status, "unpaid"))),
    db
      .select({ id: tickets.id, subject: tickets.subject })
      .from(tickets)
      .where(and(eq(tickets.userId, user.id), inArray(tickets.status, ["answered"]))),
    db.select().from(announcements).where(eq(announcements.published, true)).orderBy(desc(announcements.createdAt)).limit(2),
  ]);

  const notices: Notice[] = [
    ...mine
      .filter((s) => s.status === "failed")
      .map((s) => ({ title: `${s.name} kurulamadı`, detail: "Destek ekibimiz bilgilendirildi", href: `/panel/hizmet/${s.id}`, tone: "red" as const })),
    ...mine
      .filter((s) => s.status === "suspended")
      .map((s) => ({ title: `${s.name} askıya alındı`, detail: "Ayrıntılar için hizmet sayfasına bak", href: `/panel/hizmet/${s.id}`, tone: "gold" as const })),
    ...unpaid.map((i) => ({ title: `${i.number} ödenmedi`, detail: "Ödemek için tıkla", href: "/panel/faturalar", tone: "gold" as const })),
    ...answered.map((t) => ({ title: "Destek yanıtladı", detail: t.subject, href: `/panel/destek/${t.id}`, tone: "green" as const })),
    ...news.map((a) => ({ title: a.title, detail: a.body.slice(0, 80), href: "/panel", tone: "blue" as const })),
  ];

  const running = mine.filter((s) => s.status === "active" && !s.sleeping).length;
  const broken = mine.filter((s) => ["failed", "suspended"].includes(s.status)).length;
  const ops: OpsStatus = {
    total: mine.length,
    online: running,
    label: mine.length === 0 ? "Hizmet yok" : broken > 0 ? "Dikkat gerekiyor" : running === mine.length ? "Her şey çalışıyor" : "Kısmen çalışıyor",
    tone: mine.length === 0 ? "gray" : broken > 0 ? "red" : running === mine.length ? "green" : "gold",
  };

  const groups: NavGroup[] = [
    {
      title: "Genel",
      items: [
        { href: "/panel", label: "Kontrol paneli", icon: "dashboard" },
        { href: "/panel/market", label: "Market", icon: "basket" },
        { href: "/panel/ucretsiz", label: "Ücretsiz sunucu", icon: "gift" },
        { href: "/panel/deneme", label: "Premium deneme", icon: "bolt" },
      ],
    },
    {
      title: "Kullanıcı",
      items: [
        { href: "/panel/faturalar", label: "Faturalar", icon: "file", badge: unpaid.length || undefined },
        { href: "/panel/bakiye", label: "Bakiye", icon: "wallet" },
        { href: "/panel/destek", label: "Destek talepleri", icon: "headset", badge: answered.length || undefined },
        { href: "/panel/hesap", label: "Kullanıcı profili", icon: "user" },
      ],
    },
    {
      title: "Topluluk",
      items: [
        { href: "/panel/pazar", label: "Pazar yeri", icon: "store" },
        { href: "/afk/panel", label: "AFK bot", icon: "bot" },
        { href: "/sunucular", label: "Sunucu listesi", icon: "list" },
      ],
    },
    ...(can(user, "admin.access") ? [{ title: "Yönetim", items: [{ href: "/admin", label: "Yönetici paneli", icon: "gear" as const }] }] : []),
  ];

  return (
    <AppShell area="panel" groups={groups} user={{ name: user.name ?? "", email: user.email }} notices={notices} ops={ops} logout={logout}>
      {children}
    </AppShell>
  );
}
