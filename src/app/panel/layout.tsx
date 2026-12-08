import Image from "next/image";
import Link from "next/link";
import { logout } from "@/app/(auth)/actions";
import { NavLink } from "@/components/ui";
import { can, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Müşteri paneli", robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 md:flex-row">
      <aside className="md:w-56 md:shrink-0">
        <Link href="/" className="mb-6 flex items-center gap-2 px-3 font-semibold">
          <Image src="/logo.png" alt="" width={28} height={28} className="rounded-md" />
          Hova Nodes
        </Link>
        <nav className="space-y-1">
          <NavLink href="/panel">Hizmetlerim</NavLink>
          <NavLink href="/panel/ucretsiz">Ücretsiz sunucu</NavLink>
          <NavLink href="/panel/deneme">Premium deneme</NavLink>
          <NavLink href="/panel/bakiye">Bakiye</NavLink>
          <NavLink href="/panel/pazar">Pazar yeri satışlarım</NavLink>
          <NavLink href="/#paketler">Yeni sipariş</NavLink>
          <NavLink href="/panel/faturalar">Faturalar</NavLink>
          <NavLink href="/panel/destek">Destek</NavLink>
          <NavLink href="/panel/hesap">Hesabım</NavLink>
          {can(user, "admin.access") && <NavLink href="/admin">Admin paneli</NavLink>}
        </nav>
        <form action={logout} className="mt-6 px-3">
          <button className="text-sm text-muted hover:text-foreground">Çıkış yap</button>
        </form>
      </aside>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
