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
    <div className="flex min-h-screen flex-1 gap-4 p-0 lg:p-4">
      {/* Yan panel */}
      <aside
        className={
          "shell-panel print:hidden fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col !rounded-l-none transition-transform lg:sticky lg:top-4 lg:h-[calc(100vh-2rem)] lg:translate-x-0 lg:!rounded-[28px] " +
          (menu ? "translate-x-0" : "-translate-x-full")
        }
      >
        <Link href="/" className="mx-5 mt-6 mb-2 flex items-center gap-3">
          <Image src="/logo.png" alt="" width={44} height={44} className="rounded-xl" />
          <span className="text-[22px] font-extrabold tracking-tight">HovaNodes</span>
        </Link>

        <nav className="mt-4 flex-1 space-y-6 overflow-y-auto px-4 pb-4">
          {groups.map((g, i) => (
            <div key={i}>
              {g.title && <p className="mb-2 px-3 text-[12px] font-bold uppercase tracking-wide text-faint">{g.title}</p>}
              <ul className="space-y-1">
                {g.items.map((it) => {
                  const active = isActive(it.href);
                  return (
                    <li key={it.href}>
                      <Link
                        href={it.href}
                        onClick={() => setMenu(false)}
                        aria-current={active ? "page" : undefined}
                        className={
                          "relative flex items-center gap-3.5 rounded-2xl px-4 py-2.5 text-[15px] transition " +
                          (active ? "bg-surface-2 font-semibold text-foreground" : "text-muted hover:bg-surface hover:text-foreground")
                        }
                      >
                        {active && <span className="absolute inset-y-2.5 left-1.5 w-[3px] rounded-full bg-foreground" />}
                        <Icon name={it.icon} className="h-5 w-5 shrink-0" />
                        <span className="flex-1 truncate">{it.label}</span>
                        {it.badge ? (
                          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-redstone px-1.5 text-[11px] font-bold text-white">{it.badge}</span>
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
            <div className="mx-4 mb-3 rounded-2xl border border-border bg-background/40 px-4 py-3.5">
              <p className="text-[13px] text-muted">{area === "admin" ? "Altyapı" : "Hizmet durumu"}</p>
              <p className={"mt-1.5 flex items-center gap-2 text-[15px] font-semibold " + TONE_TEXT[ops.tone]}>
                <span className={"h-2.5 w-2.5 rounded-full " + TONE_DOT[ops.tone]} />
                {ops.label}
              </p>
              <p className="mt-2 text-[13px] text-muted">
                {ops.total === 0 ? "Henüz hizmet yok" : `${ops.total} hizmetten ${ops.online} tanesi çalışıyor`}
              </p>
            </div>
          )}
        <UserMenu display={display} initials={initials} email={user.email} area={area} logout={logout} />
      </aside>
      {menu && <button aria-label="Menüyü kapat" className="fixed inset-0 z-40 bg-black/70 lg:hidden" onClick={() => setMenu(false)} />}

      {/* İçerik paneli */}
      <div className="shell-panel flex min-w-0 flex-1 flex-col !rounded-none border-0 lg:!rounded-[28px] lg:border print:!border-0 print:!bg-white">
        <header className="flex items-center gap-3 px-4 pt-4 sm:px-8 sm:pt-6 print:hidden">
          <button className="rounded-xl p-2.5 text-muted hover:bg-surface hover:text-foreground lg:hidden" onClick={() => setMenu(true)} aria-label="Menüyü aç">
            <Icon name="menu" className="h-5 w-5" />
          </button>
          <CommandSearch groups={groups} />
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <Notifications notices={notices} />
            <div className="hidden sm:block">
              <CurrencySwitch />
            </div>
            {area === "panel" ? (
              <Link href="/panel/market" title="Yeni sipariş" className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:bg-surface hover:text-foreground">
                <Icon name="cart" className="h-5 w-5" />
              </Link>
            ) : (
              <Link href="/panel" className="btn-mc-ghost !rounded-xl !px-3.5 !py-2 text-sm">
                Müşteri paneli
              </Link>
            )}
          </div>
        </header>
        <main className="w-full flex-1 px-4 pt-8 pb-12 sm:px-8 sm:pt-10">{children}</main>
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
    <div ref={ref} className="relative mx-4 mb-4 border-t border-border pt-4">
      {open && (
        <div className="absolute bottom-full left-0 right-0 mb-2 overflow-hidden rounded-2xl border border-border-2 bg-surface-2 p-1.5 shadow-2xl shadow-black/60">
          <Link href="/panel/hesap" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-white/5">
            <Icon name="user" /> Profil ve güvenlik
          </Link>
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
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-surface">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#38bdf8] to-[#0284c7] text-[15px] font-bold text-white">
          {initials || "?"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{display}</span>
          <span className="block truncate text-[13px] text-muted">{email}</span>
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
    <div className="relative w-full max-w-md">
      <div className="flex h-12 items-center gap-3 rounded-2xl border border-border bg-background/50 px-4 focus-within:border-border-2">
        <Icon name="search" className="h-[18px] w-[18px] text-muted" />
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
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
        />
        <span className="hidden items-center gap-1 sm:flex">
          <kbd className="rounded-md border border-border-2 px-1.5 py-0.5 font-sans text-[11px] text-muted">Ctrl</kbd>
          <kbd className="rounded-md border border-border-2 px-1.5 py-0.5 font-sans text-[11px] text-muted">K</kbd>
        </span>
      </div>
      {open && hits.length > 0 && (
        <ul className="absolute left-0 right-0 top-full z-50 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-border-2 bg-surface-2 p-1.5 shadow-2xl shadow-black/60">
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
        className="relative grid h-11 w-11 place-items-center rounded-xl text-muted hover:bg-surface hover:text-foreground"
      >
        <Icon name="bell" className="h-5 w-5" />
        {notices.length > 0 && (
          <span className="absolute right-1.5 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-redstone px-1 text-[11px] font-bold text-white">
            {notices.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 rounded-2xl border border-border-2 bg-surface-2 p-2 shadow-2xl shadow-black/60">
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
