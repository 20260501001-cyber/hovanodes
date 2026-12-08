import Image from "next/image";
import Link from "next/link";
import { logout } from "@/app/(auth)/actions";
import { NavLink } from "@/components/ui";
import { can, requirePermission } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePermission("admin.access");
  const links: [string, string, Parameters<typeof can>[1]][] = [
    ["/admin", "Genel bakış", "admin.access"],
    ["/admin/hizmetler", "Hizmetler", "services.manage"],
    ["/admin/kullanicilar", "Kullanıcılar", "users.manage"],
    ["/admin/faturalar", "Faturalar", "billing.manage"],
    ["/admin/kuponlar", "Kuponlar", "billing.manage"],
    ["/admin/destek", "Destek", "tickets.reply"],
    ["/admin/urunler", "Ürünler", "products.manage"],
    ["/admin/pazar", "Pazar yeri", "products.manage"],
    ["/admin/afk", "AFK sistemi", "settings.manage"],
    ["/admin/saglayicilar", "Bağlantılar ve node'lar", "settings.manage"],
    ["/admin/ayarlar", "Ayarlar", "settings.manage"],
    ["/admin/roller", "Roller", "settings.manage"],
    ["/admin/duyurular", "Duyurular", "settings.manage"],
    ["/admin/loglar", "İşlem kayıtları", "settings.manage"],
  ];
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 md:flex-row">
      <aside className="md:w-56 md:shrink-0">
        <Link href="/admin" className="mb-6 flex items-center gap-2 px-3 font-semibold">
          <Image src="/logo.png" alt="" width={28} height={28} className="rounded-md" />
          Hova Admin
        </Link>
        <nav className="space-y-1">
          {links.filter(([, , p]) => can(user, p)).map(([href, label]) => (
            <NavLink key={href} href={href}>{label}</NavLink>
          ))}
          <NavLink href="/panel">Müşteri paneli</NavLink>
        </nav>
        <form action={logout} className="mt-6 px-3">
          <button className="text-sm text-muted hover:text-foreground">Çıkış yap</button>
        </form>
      </aside>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
