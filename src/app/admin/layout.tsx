import { eq, inArray, isNull, sql } from "drizzle-orm";
import { logout } from "@/app/(auth)/actions";
import { AppShell, type NavGroup, type NavItem } from "@/components/app-shell";
import { db } from "@/db";
import { abuseEvents, marketItems, services, tickets, users, withdrawals } from "@/db/schema";
import { can, requirePermission, type Permission } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePermission("admin.access");
  const n = async (q: Promise<{ n: number }[]>) => Number((await q)[0]?.n ?? 0) || undefined;
  const [openTickets, failed, pendingItems, pendingWd, flagged, abuse] = await Promise.all([
    n(db.select({ n: sql<number>`count(*)` }).from(tickets).where(inArray(tickets.status, ["open", "customer_reply"]))),
    n(db.select({ n: sql<number>`count(*)` }).from(services).where(eq(services.status, "failed"))),
    n(db.select({ n: sql<number>`count(*)` }).from(marketItems).where(eq(marketItems.status, "pending"))),
    n(db.select({ n: sql<number>`count(*)` }).from(withdrawals).where(eq(withdrawals.status, "pending"))),
    n(db.select({ n: sql<number>`count(*)` }).from(users).where(eq(users.flaggedForReview, true))),
    n(db.select({ n: sql<number>`count(*)` }).from(abuseEvents).where(isNull(abuseEvents.resolvedAt))),
  ]);
  const item = (href: string, label: string, icon: NavItem["icon"], perm: Permission, badge?: number): NavItem & { perm: Permission } => ({
    href, label, icon, perm, badge,
  });
  const raw = [
    { title: undefined, items: [item("/admin", "Genel bakış", "chart", "admin.access")] },
    {
      title: "Müşteriler",
      items: [
        item("/admin/hizmetler", "Hizmetler", "server", "services.manage", failed),
        item("/admin/kullanicilar", "Kullanıcılar", "users", "users.manage", flagged),
        item("/admin/destek", "Destek", "help", "tickets.reply", openTickets),
        item("/admin/guvenlik", "Güvenlik", "shield", "services.manage", abuse),
      ],
    },
    {
      title: "Satış",
      items: [
        item("/admin/faturalar", "Faturalar", "receipt", "billing.manage"),
        item("/admin/kuponlar", "Kuponlar", "tag", "billing.manage"),
        item("/admin/urunler", "Ürünler", "box", "products.manage"),
        item("/admin/pazar", "Pazar yeri", "store", "products.manage", (pendingItems ?? 0) + (pendingWd ?? 0) || undefined),
      ],
    },
    {
      title: "Sistem",
      items: [
        item("/admin/saglayicilar", "Bağlantılar ve node'lar", "plug", "settings.manage"),
        item("/admin/afk", "AFK sistemi", "bot", "settings.manage"),
        item("/admin/ayarlar", "Ayarlar", "gear", "settings.manage"),
        item("/admin/roller", "Roller", "key", "settings.manage"),
        item("/admin/duyurular", "Duyurular", "megaphone", "settings.manage"),
        item("/admin/loglar", "İşlem kayıtları", "list", "settings.manage"),
      ],
    },
  ];
  const groups: NavGroup[] = raw
    .map((g) => ({
      title: g.title,
      items: g.items.filter((i) => can(user, i.perm)).map((i) => ({ href: i.href, label: i.label, icon: i.icon, badge: i.badge })),
    }))
    .filter((g) => g.items.length > 0);
  return (
    <AppShell area="admin" groups={groups} user={{ name: user.name ?? "", email: user.email }} logout={logout}>
      {children}
    </AppShell>
  );
}
