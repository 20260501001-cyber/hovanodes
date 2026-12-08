import { and, eq, inArray, sql } from "drizzle-orm";
import { logout } from "@/app/(auth)/actions";
import { AppShell, type NavGroup } from "@/components/app-shell";
import { db } from "@/db";
import { invoices, tickets } from "@/db/schema";
import { can, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Müşteri paneli", robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [[unpaid], [answered]] = await Promise.all([
    db.select({ n: sql<number>`count(*)` }).from(invoices).where(and(eq(invoices.userId, user.id), eq(invoices.status, "unpaid"))),
    db.select({ n: sql<number>`count(*)` }).from(tickets).where(and(eq(tickets.userId, user.id), inArray(tickets.status, ["answered"]))),
  ]);
  const groups: NavGroup[] = [
    {
      items: [
        { href: "/panel", label: "Genel bakış", icon: "home" },
        { href: "/panel/ucretsiz", label: "Ücretsiz sunucu", icon: "gift" },
        { href: "/panel/deneme", label: "Premium deneme", icon: "bolt" },
      ],
    },
    {
      title: "Hesap",
      items: [
        { href: "/panel/faturalar", label: "Faturalar", icon: "receipt", badge: Number(unpaid.n) || undefined },
        { href: "/panel/bakiye", label: "Bakiye", icon: "wallet" },
        { href: "/panel/destek", label: "Destek", icon: "help", badge: Number(answered.n) || undefined },
        { href: "/panel/hesap", label: "Güvenlik ve profil", icon: "user" },
      ],
    },
    {
      title: "Topluluk",
      items: [
        { href: "/panel/pazar", label: "Pazar yeri", icon: "store" },
        { href: "/afk/panel", label: "AFK bot paneli", icon: "bot" },
        { href: "/sunucular", label: "Sunucu listesi", icon: "list" },
      ],
    },
    ...(can(user, "admin.access") ? [{ title: "Yönetim", items: [{ href: "/admin", label: "Admin paneli", icon: "shield" as const }] }] : []),
  ];
  return (
    <AppShell area="panel" groups={groups} user={{ name: user.name ?? "", email: user.email }} logout={logout}>
      {children}
    </AppShell>
  );
}
