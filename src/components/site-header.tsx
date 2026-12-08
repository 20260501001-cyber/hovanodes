import Image from "next/image";
import Link from "next/link";
import { CurrencySwitch } from "./currency";

const links = [
  { href: "/#paketler", label: "Paketler" },
  { href: "/afk", label: "AFK Bot" },
  { href: "/pazar", label: "Pazar Yeri" },
  { href: "/sunucular", label: "Sunucu Listesi" },
  { href: "/#sss", label: "SSS" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
        <Link href="/" className="flex items-center gap-2 font-display text-lg">
          <Image src="/logo.png" alt="Hova Nodes" width={32} height={32} className="rounded-md" />
          Hova Nodes
        </Link>
        <nav className="hidden gap-6 text-sm text-muted lg:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-foreground">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3 text-sm">
          <div className="hidden sm:block">
            <CurrencySwitch />
          </div>
          <Link href="/giris" className="text-muted hover:text-foreground">
            Giriş
          </Link>
          <Link href="/kayit" className="btn-mc py-2">
            Kayıt ol
          </Link>
        </div>
      </div>
    </header>
  );
}
