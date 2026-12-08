import Image from "next/image";
import Link from "next/link";

const links = [
  { href: "/#minecraft", label: "Minecraft" },
  { href: "/#web-hosting", label: "Web Hosting" },
  { href: "/#ozellikler", label: "Özellikler" },
  { href: "/#sss", label: "SSS" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Image src="/logo.png" alt="Hova Nodes" width={32} height={32} className="rounded-md" />
          Hova Nodes
        </Link>
        <nav className="hidden gap-8 text-sm text-muted md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-foreground">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3 text-sm">
          <Link href="/giris" className="text-muted hover:text-foreground">
            Giriş
          </Link>
          <Link href="/kayit" className="rounded-lg bg-accent px-4 py-2 font-medium text-background hover:opacity-90">
            Ücretsiz başla
          </Link>
        </div>
      </div>
    </header>
  );
}
