import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { getCompany } from "@/lib/company";

export const dynamic = "force-dynamic";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const company = await getCompany();
  return (
    <div className="flex min-h-dvh flex-1 flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <Image src="/logo.png" alt="Hova Nodes" width={28} height={28} className="rounded-md" priority />
          <span className="text-[16px] font-bold tracking-tight">HovaNodes</span>
        </Link>
        <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] text-muted transition hover:text-foreground">
          <Icon name="arrow" className="h-3.5 w-3.5 rotate-180" /> Ana sayfa
        </Link>
      </header>

      {/* Form üstten sabit boşlukla hizalanır; hata mesajı çıkınca yerinden oynamaz. */}
      <main className="flex flex-1 justify-center px-4 pb-12 pt-10 sm:pt-[clamp(2.5rem,10vh,6rem)]">
        <div className="card-mc h-fit w-full max-w-[420px] p-6 sm:p-8">{children}</div>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border px-4 py-4 text-[13px] text-faint sm:px-6">
        <p>© {new Date().getFullYear()} {company.name}</p>
        <nav className="flex gap-4">
          <Link href="/gizlilik" className="hover:text-foreground">Gizlilik</Link>
          <Link href="/kullanim-sartlari" className="hover:text-foreground">Şartlar</Link>
          <Link href="/kurumsal" className="hover:text-foreground">Kurumsal</Link>
        </nav>
      </footer>
    </div>
  );
}
