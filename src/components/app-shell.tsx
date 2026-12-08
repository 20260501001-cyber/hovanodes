"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CurrencySwitch } from "./currency";
import { Icon, type IconName } from "./icons";

export type NavItem = { href: string; label: string; icon: IconName; badge?: number | string };
export type NavGroup = { title?: string; items: NavItem[] };
export type Notice = { title: string; detail?: string; href: string; tone?: "red" | "gold" | "green" | "blue" };
export type OpsStatus = { total: number; online: number; label: string; tone: "green" | "gold" | "red" | "gray" };

const TONE_DOT = { green: "bg-accent", gold: "bg-gold", red: "bg-redstone", blue: "bg-link", gray: "bg-faint" };
const TONE_TEXT = { green: "text-accent", gold: "text-gold", red: "text-redstone", gray: "text-muted" };

/** Müşteri paneli ve admin için ortak iskelet: yan panel, üst çubuk, arama, bildirimler. */
export function AppShell({
  area,
  groups,
  user,
  notices = [],
  ops,
  logout,
  children,
}: {
  area: "panel" | "admin";
  groups: NavGroup[];
  user: { name: string; email: string };
  notices?: Notice[];
  ops?: OpsStatus;
  logout: () => Promise<void>;
  children: ReactNode;
}) {
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const root = area === "admin" ? "/admin" : "/panel";
  const isActive = (href: string) => (href === root ? path === root : path === href || path.startsWith(href + "/"));
  const display = user.name || user.email.split("@")[0];
  const initials = display
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  return (
    <div className="flex min-h-screen w-full flex-1 lg:bg-[linear-gradient(to_right,var(--panel)_248px,var(--border)_248px,var(--border)_249px,transparent_249px)]">
      {/* Yan panel: masaüstünde sabit, kendi içinde kayar */}
      <aside
        className={
          "print:hidden fixed inset-y-0 left-0 z-50 flex w-[248px] flex-col border-r border-border bg-panel transition-transform lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0 " +
          (menu ? "translate-x-0" : "-translate-x-full")
        }
      >
        <Link href="/" className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-5">
          <Image src="/logo.png" alt="" width={28} height={28} className="rounded-md" />
          <span className="text-[16px] font-bold tracking-tight">HovaNodes</span>
          {area === "admin" && <span className="ml-auto rounded-md border border-border-2 px-1.5 py-0.5 text-[12px] text-muted">Yönetim</span>}
        </Link>

        <nav className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {groups.map((g, i) => (
            <div key={i}>
              {g.title && <p className="mb-1.5 px-3 text-[12px] font-medium text-faint">{g.title}</p>}
              <ul className="space-y-0.5">
                {g.items.map((it) => {
                  const active = isActive(it.href);
                  return (
                    <li key={it.href}>
                      <Link
                        href={it.href}
                        onClick={() => setMenu(false)}
                        aria-current={active ? "page" : undefined}
                        className={
                          "relative flex h-9 items-center gap-3 rounded-lg px-3 text-[14px] transition " +
                          (active ? "bg-surface-2 font-medium text-foreground" : "text-muted hover:bg-surface hover:text-foreground")
                        }
                      >
                        {active && <span className="absolute inset-y-2 -left-3 w-[2px] rounded-full bg-accent" />}
                        <Icon name={it.icon} className={"h-4 w-4 shrink-0 " + (active ? "text-accent" : "")} />
                        <span className="flex-1 truncate">{it.label}</span>
                        {it.badge ? (
                          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-redstone/15 px-1.5 text-[12px] font-semibold text-redstone">{it.badge}</span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

        </nav>

        {ops && (
            <div className="shrink-0 border-t border-border px-5 py-3">
              <p className={"flex items-center gap-2 text-[13px] font-medium " + TONE_TEXT[ops.tone]}>
                <span className={"h-2 w-2 rounded-full " + TONE_DOT[ops.tone]} />
                {ops.label}
              </p>
              <p className="mt-0.5 text-[12px] text-faint">
                {ops.total === 0 ? "Henüz hizmet yok" : `${ops.total} hizmetten ${ops.online} tanesi çalışıyor`}
              </p>
            </div>
          )}
        <UserMenu display={display} initials={initials} email={user.email} area={area} logout={logout} />
      </aside>
      {menu && <button aria-label="Menüyü kapat" className="fixed inset-0 z-40 bg-black/70 lg:hidden" onClick={() => setMenu(false)} />}

      {/* İçerik paneli */}
      <div className="flex min-w-0 flex-1 flex-col print:!bg-white">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur sm:gap-3 sm:px-6 print:hidden">
          <button className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface hover:text-foreground lg:hidden" onClick={() => setMenu(true)} aria-label="Menüyü aç">
            <Icon name="menu" className="h-[18px] w-[18px]" />
          </button>
          <CommandSearch groups={groups} />
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            <Notifications notices={notices} />
            <div className="hidden sm:block">
              <CurrencySwitch />
            </div>
            {area === "panel" ? (
              <Link href="/panel/market" title="Yeni sipariş" className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface hover:text-foreground">
                <Icon name="cart" className="h-[18px] w-[18px]" />
              </Link>
            ) : (
              <Link href="/panel" className="btn-mc-ghost !h-8 !px-3 !text-[13px] hidden sm:inline-flex">
                Müşteri paneli
              </Link>
            )}
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-6 pb-12 sm:px-8 sm:pt-8">{children}</main>
      </div>
    </div>
  );
}

function UserMenu({ display, initials, email, area, logout }: { display: string; initials: string; email: string; area: string; logout: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  return (
    <div ref={ref} className="relative shrink-0 border-t border-border p-2">
      {open && (
        <div className="absolute bottom-full left-0 right-0 mb-2 overflow-hidden rounded-2xl border border-border-2 bg-surface-2 p-1.5 shadow-xl shadow-black/40">
          <Link href="/panel/hesap" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-white/5">
            <Icon name="user" /> Profil ve güvenlik
          </Link>
          <div className="px-3 py-2 sm:hidden"><CurrencySwitch /></div>
          {area === "panel" && (
            <Link href="/panel/bakiye" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-white/5">
              <Icon name="wallet" /> Bakiye
            </Link>
          )}
          <form action={logout}>
            <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-redstone hover:bg-redstone/10">
              <Icon name="logout" /> Çıkış yap
            </button>
          </form>
        </div>
      )}
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-surface">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border-2 bg-surface-2 text-[12px] font-semibold text-foreground">
          {initials || "?"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">{display}</span>
          <span className="block truncate text-[12px] text-faint">{email}</span>
        </span>
        <Icon name="chevron" className={"h-4 w-4 text-muted transition " + (open ? "rotate-180" : "")} />
      </button>
    </div>
  );
}

function CommandSearch({ groups }: { groups: NavGroup[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const all = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const norm = (s: string) => s.toLocaleLowerCase("tr");
  const hits = q ? all.filter((i) => norm(i.label).includes(norm(q))) : all;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    setQ("");
    input.current?.blur();
    router.push(href);
  };

  return (
    <div className="relative min-w-0 flex-1 sm:max-w-sm">
      <div className="flex h-9 items-center gap-2.5 rounded-lg border border-border bg-surface px-3 focus-within:border-border-2">
        <Icon name="search" className="h-4 w-4 shrink-0 text-faint" />
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") setSel((s) => Math.min(s + 1, hits.length - 1));
            if (e.key === "ArrowUp") setSel((s) => Math.max(s - 1, 0));
            if (e.key === "Enter" && hits[sel]) go(hits[sel].href);
            if (e.key === "Escape") input.current?.blur();
          }}
          placeholder="Ara..."
          className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint"
        />
        <span className="hidden items-center gap-1 sm:flex">
          <kbd className="rounded-md border border-border-2 px-1.5 py-0.5 font-sans text-[12px] text-muted">Ctrl</kbd>
          <kbd className="rounded-md border border-border-2 px-1.5 py-0.5 font-sans text-[12px] text-muted">K</kbd>
        </span>
      </div>
      {open && hits.length > 0 && (
        <ul className="absolute left-0 right-0 top-full z-50 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-border-2 bg-surface-2 p-1.5 shadow-xl shadow-black/40">
          {hits.map((h, i) => (
            <li key={h.href}>
              <button
                onMouseDown={(e) => {
                  e.preventDefault();
                  go(h.href);
                }}
                onMouseEnter={() => setSel(i)}
                className={"flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm " + (i === sel ? "bg-white/5" : "")}
              >
                <Icon name={h.icon} className="h-4 w-4 text-muted" />
                {h.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Notifications({ notices }: { notices: Notice[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        title="Bildirimler"
        className="relative grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface hover:text-foreground"
      >
        <Icon name="bell" className="h-[18px] w-[18px]" />
        {notices.length > 0 && (
          <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-redstone px-1 text-[12px] font-semibold leading-none text-white">
            {notices.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl border border-border-2 bg-surface-2 p-2 shadow-xl shadow-black/40">
          <p className="px-3 pt-2 pb-1 text-sm font-semibold">Bildirimler</p>
          {notices.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted">Yeni bildirim yok.</p>
          ) : (
            <ul>
              {notices.map((n, i) => (
                <li key={i}>
                  <Link href={n.href} onClick={() => setOpen(false)} className="flex gap-3 rounded-xl px-3 py-2.5 hover:bg-white/5">
                    <span className={"mt-1.5 h-2 w-2 shrink-0 rounded-full " + TONE_DOT[n.tone ?? "blue"]} />
                    <span className="min-w-0">
                      <span className="block text-sm">{n.title}</span>
                      {n.detail && <span className="block truncate text-xs text-muted">{n.detail}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
