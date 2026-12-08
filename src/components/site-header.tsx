import Image from "next/image";
import Link from "next/link";
import { CurrencySwitch } from "./currency";
import { Icon } from "./icons";

const links = [
  { href: "/#paketler", label: "Paketler" },
  { href: "/afk", label: "AFK bot" },
  { href: "/pazar", label: "Pazar yeri" },
  { href: "/sunucular", label: "Sunucu listesi" },
  { href: "/#sss", label: "Sorular" },
];

/** Genel sayfaların üst menüsü: panel kabuğuyla aynı yuvarlak panel dili. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 px-3 pt-3 sm:px-4 sm:pt-4">
      <div className="shell-panel mx-auto flex h-[68px] max-w-7xl items-center gap-6 !rounded-[22px] bg-panel/90 px-4 backdrop-blur sm:px-5">
        <Link href="/" className="flex items-center gap-2.5">
          <Image src="/logo.png" alt="Hova Nodes" width={36} height={36} className="rounded-[10px]" priority />
          <span className="text-[19px] font-extrabold tracking-tight">HovaNodes</span>
        </Link>
        <nav className="hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-xl px-3.5 py-2 text-[15px] text-muted transition hover:bg-surface hover:text-foreground">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden sm:block">
            <CurrencySwitch />
          </div>
          <Link href="/giris" className="hidden rounded-xl px-3.5 py-2 text-[15px] font-medium text-muted hover:text-foreground sm:block">
            Giriş yap
          </Link>
          <Link href="/kayit" className="btn-mc !py-2.5">
            Hesap aç
          </Link>
          <details className="relative lg:hidden">
            <summary className="grid h-11 w-11 cursor-pointer list-none place-items-center rounded-xl text-muted hover:bg-surface hover:text-foreground [&::-webkit-details-marker]:hidden">
              <Icon name="menu" className="h-5 w-5" />
            </summary>
            <div className="absolute right-0 top-full mt-2 w-60 rounded-2xl border border-border-2 bg-surface-2 p-2 shadow-2xl shadow-black/60">
              {links.map((l) => (
                <Link key={l.href} href={l.href} className="block rounded-xl px-3 py-2.5 text-[15px] hover:bg-white/5">
                  {l.label}
                </Link>
              ))}
              <Link href="/giris" className="block rounded-xl px-3 py-2.5 text-[15px] hover:bg-white/5">Giriş yap</Link>
              <div className="px-3 pt-2 pb-1"><CurrencySwitch /></div>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
