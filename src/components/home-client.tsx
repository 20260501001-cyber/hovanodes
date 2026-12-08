"use client";

import Link from "next/link";
import { useState } from "react";
import { Money } from "./currency";

/* ---------- Sekmeli panel önizlemesi ---------- */

const PREVIEWS = {
  minecraft: {
    label: "Minecraft",
    title: "Survival SMP",
    addr: "play.hovanodes.com",
    stats: [["RAM", "2,7 / 4 GB"], ["CPU", "%19"], ["Oyuncu", "12 / 40"]],
    lines: [
      "[INFO] Starting minecraft server version 1.21.4",
      "[INFO] Loading Paper 1.21.4",
      "[INFO] Preparing level \"world\"",
      "[DONE] Done (2.84s)! For help, type \"help\"",
      "[JOIN] Steve joined the game",
    ],
  },
  discord_bot: {
    label: "Discord Bot",
    title: "HovaBot",
    addr: "Node.js 22",
    stats: [["RAM", "96 / 512 MB"], ["CPU", "%2"], ["Durum", "Çevrimiçi"]],
    lines: ["> npm start", "Logged in as HovaBot#4021", "Slash komutları yüklendi (24)", "Hazır: 3 sunucuda aktif"],
  },
  web: {
    label: "Web Hosting",
    title: "ornek.com",
    addr: "Plesk · PHP 8.3",
    stats: [["Disk", "1,2 / 10 GB"], ["SSL", "Açık"], ["E-posta", "5 hesap"]],
    lines: ["SSL sertifikası yenilendi", "WordPress 6.7 kuruldu", "Günlük yedek alındı (02:00)"],
  },
  afk: {
    label: "AFK Bot",
    title: "Steve_AFK",
    addr: "play.ornek.net",
    stats: [["Can", "20 / 20"], ["Açlık", "18 / 20"], ["Ping", "38 ms"]],
    lines: ["Sunucuya bağlandı", "Anti-AFK aktif", "Makro çalıştı: /warp afk", "7/24 çevrimiçi · 3 gün 4 saat"],
  },
} as const;

export function PanelPreview() {
  const [tab, setTab] = useState<keyof typeof PREVIEWS>("minecraft");
  const p = PREVIEWS[tab];
  return (
    <div className="card-mc overflow-hidden text-left">
      <div className="flex gap-1 border-b border-border bg-background/60 p-2">
        {(Object.keys(PREVIEWS) as (keyof typeof PREVIEWS)[]).map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={"rounded-md px-3 py-1.5 text-xs font-semibold " + (tab === k ? "bg-accent-2 text-accent-ink" : "text-muted hover:text-foreground")}
          >
            {PREVIEWS[k].label}
          </button>
        ))}
      </div>
      <div className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-semibold">{p.title}</p>
            <p className="font-mono text-xs text-muted">{p.addr}</p>
          </div>
          <span className="flex items-center gap-1.5 text-xs text-accent">
            <span className="h-2 w-2 rounded-full bg-accent" /> Çevrimiçi
          </span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {p.stats.map(([k, v]) => (
            <div key={k} className="rounded-md border border-border bg-background/50 p-2">
              <p className="text-[10px] uppercase tracking-wide text-muted">{k}</p>
              <p className="text-sm font-semibold">{v}</p>
            </div>
          ))}
        </div>
        <pre className="mt-4 h-36 overflow-hidden rounded-md border border-border bg-black p-3 font-mono text-[11px] leading-5 text-green-300/90">
          {p.lines.join("\n")}
          {"\n> "}
          <span className="animate-pulse">▍</span>
        </pre>
      </div>
    </div>
  );
}

/* ---------- Sekmeli paketler ---------- */

export type PlanCard = {
  name: string;
  priceUsd: number;
  specs: string[];
  badge?: string;
  popular?: boolean;
  href: string;
  cta: string;
};

const CAT_LABELS: Record<string, string> = {
  minecraft: "Minecraft",
  discord_bot: "Discord Bot",
  web_hosting: "Web Hosting",
  afk: "AFK Bot",
};

export function PackageTabs({ groups }: { groups: Record<string, PlanCard[]> }) {
  const keys = Object.keys(CAT_LABELS).filter((k) => groups[k]?.length);
  const [tab, setTab] = useState(keys[0] ?? "minecraft");
  const plans = groups[tab] ?? [];
  return (
    <div>
      <div className="mx-auto mb-8 flex w-fit flex-wrap justify-center gap-1 rounded-lg border border-border bg-surface p-1">
        {keys.map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={"rounded-md px-4 py-2 text-sm font-semibold " + (tab === k ? "bg-accent-2 text-accent-ink" : "text-muted hover:text-foreground")}
          >
            {CAT_LABELS[k]}
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((p) => (
          <article key={p.name} className={"card-mc flex flex-col p-5 " + (p.popular ? "ring-2 ring-accent" : "")}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg">{p.name}</h3>
              {(p.badge || p.popular) && (
                <span className="rounded bg-accent-2 px-2 py-0.5 text-[10px] font-bold uppercase text-accent-ink">
                  {p.badge ?? "En popüler"}
                </span>
              )}
            </div>
            <p className="mt-3 text-3xl font-bold">
              <Money usd={p.priceUsd} suffix={p.priceUsd ? " / ay" : undefined} />
            </p>
            <ul className="mt-4 flex-1 space-y-1.5 text-sm text-muted">
              {p.specs.map((s) => (
                <li key={s} className="flex gap-2">
                  <span className="text-accent">■</span> {s}
                </li>
              ))}
            </ul>
            <Link href={p.href} className={(p.popular ? "btn-mc" : "btn-mc-ghost") + " mt-5"}>
              {p.cta}
            </Link>
          </article>
        ))}
      </div>
    </div>
  );
}
