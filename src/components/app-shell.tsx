"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { CurrencySwitch } from "./currency";
import { Icon, type IconName } from "./icons";

export type NavItem = { href: string; label: string; icon: IconName; badge?: number | string };
export type NavGroup = { title?: string; items: NavItem[] };

/** Müşteri paneli ve admin için ortak yan menü + üst bar. */
export function AppShell({
  area,
  groups,
  user,
  extra,
  logout,
  children,
}: {
  area: "panel" | "admin";
  groups: NavGroup[];
  user: { name: string; email: string };
  extra?: ReactNode;
  logout: () => Promise<void>;
  children: ReactNode;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const root = area === "admin" ? "/admin" : "/panel";
  const isActive = (href: string) => (href === root ? path === root : path === href || path.startsWith(href + "/"));
  const initials = (user.name || user.email).trim().slice(0, 1).toUpperCase();

  const nav = (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {groups.map((g, i) => (
        <div key={i}>
          {g.title && <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted/70">{g.title}</p>}
          <ul className="space-y-0.5">
            {g.items.map((it) => {
              const active = isActive(it.href);
              return (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={
                      "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition " +
                      (active
                        ? "bg-accent/10 font-medium text-foreground"
                        : "text-muted hover:bg-white/[0.03] hover:text-foreground")
                    }
                  >
                    {active && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-accent" />}
                    <Icon name={it.icon} className={"h-[18px] w-[18px] " + (active ? "text-accent" : "text-muted group-hover:text-foreground")} />
                    <span className="flex-1 truncate">{it.label}</span>
                    {it.badge ? (
                      <span className="rounded-md bg-accent/15 px-1.5 py-0.5 text-[11px] font-semibold text-accent">{it.badge}</span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen flex-1">
      {/* Yan menü */}
      <aside
        className={
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-[#0b0d0c]/95 backdrop-blur transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 " +
          (open ? "translate-x-0" : "-translate-x-full")
        }
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <Image src="/logo.png" alt="Hova Nodes" width={30} height={30} className="rounded-md ring-1 ring-border-2" />
            <span className="font-display text-[15px] leading-none">Hova Nodes</span>
          </Link>
          <span
            className={
              "rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider " +
              (area === "admin" ? "bg-gold/15 text-gold" : "bg-accent/15 text-accent")
            }
          >
            {area === "admin" ? "Admin" : "Panel"}
          </span>
        </div>
        {nav}
        {extra && <div className="border-t border-border p-3">{extra}</div>}
        <div className="flex items-center gap-3 border-t border-border p-4">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent-3/40 font-semibold text-accent ring-1 ring-accent-3">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user.name || "Hesabım"}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <form action={logout}>
            <button title="Çıkış yap" className="rounded-md p-2 text-muted hover:bg-white/5 hover:text-redstone">
              <Icon name="logout" />
            </button>
          </form>
        </div>
      </aside>
      {open && <button aria-label="Menüyü kapat" className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setOpen(false)} />}

      {/* İçerik */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur sm:px-6">
          <button className="rounded-md p-2 text-muted hover:text-foreground lg:hidden" onClick={() => setOpen(true)} aria-label="Menüyü aç">
            <Icon name="menu" className="h-5 w-5" />
          </button>
          <div className="flex-1" />
          <CurrencySwitch />
          {area === "admin" ? (
            <Link href="/panel" className="btn-mc-ghost !px-3 !py-1.5 text-xs">
              <Icon name="user" /> Müşteri paneli
            </Link>
          ) : (
            <Link href="/#paketler" className="btn-mc !px-3 !py-1.5 text-xs">
              <Icon name="plus" /> Yeni sipariş
            </Link>
          )}
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
