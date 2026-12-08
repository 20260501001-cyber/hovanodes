import Image from "next/image";
import Link from "next/link";
import { CurrencySwitch } from "./currency";
import { HeaderAuth } from "./header-auth";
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
    <header className="sticky top-0 z-50 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <Image src="/logo.png" alt="Hova Nodes" width={28} height={28} className="rounded-md" priority />
          <span className="text-[16px] font-bold tracking-tight">HovaNodes</span>
        </Link>
        <nav className="hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-lg px-3 py-1.5 text-[14px] text-muted transition hover:text-foreground">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden sm:block">
            <CurrencySwitch />
          </div>
          <HeaderAuth />
          <details className="relative lg:hidden">
            <summary className="grid h-9 w-9 cursor-pointer list-none place-items-center rounded-xl text-muted hover:bg-surface hover:text-foreground [&::-webkit-details-marker]:hidden">
              <Icon name="menu" className="h-5 w-5" />
            </summary>
            <div className="absolute right-0 top-full mt-2 w-60 rounded-2xl border border-border-2 bg-surface-2 p-2 shadow-xl shadow-black/40">
              {links.map((l) => (
                <Link key={l.href} href={l.href} className="block rounded-xl px-3 py-2.5 text-[14px] hover:bg-white/5">
                  {l.label}
                </Link>
              ))}
              <HeaderAuth mobile />
              <div className="px-3 pt-2 pb-1"><CurrencySwitch /></div>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
