"use client";

import Link from "next/link";
import { useState } from "react";
import { Money } from "./currency";

/* ---------- Paketler: sekmeli liste ---------- */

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
  discord_bot: "Discord bot",
  web_hosting: "Web hosting",
  afk: "AFK bot",
};

const CAT_NOTE: Record<string, string> = {
  minecraft: "Paper, Purpur, Fabric, Forge, NeoForge, Velocity ve daha fazlası. Yazılımı panelden istediğin zaman değiştirirsin.",
  discord_bot: "Node.js ya da Python. Dosyalarını yükle, başlatma komutunu seç; bot kapanırsa kendiliğinden yeniden açılır.",
  web_hosting: "Plesk panel, ücretsiz SSL, e-posta hesapları ve tek tıkla WordPress.",
  afk: "Minecraft hesabın sen bilgisayar başında değilken de sunucuda kalır. Hova hesabınla giriş yaparsın.",
};

export function PackageTabs({ groups }: { groups: Record<string, PlanCard[]> }) {
  const keys = Object.keys(CAT_LABELS).filter((k) => groups[k]?.length);
  const [tab, setTab] = useState(keys[0] ?? "minecraft");
  const plans = groups[tab] ?? [];
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <p className="max-w-xl text-[17px] leading-relaxed text-muted">{CAT_NOTE[tab]}</p>
        <div className="flex gap-1 rounded-2xl border border-border bg-background/50 p-1" role="tablist">
          {keys.map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={"rounded-xl px-4 py-2 text-[15px] font-semibold transition " + (tab === k ? "bg-foreground text-background" : "text-muted hover:text-foreground")}
            >
              {CAT_LABELS[k]}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((p) => {
          const hi = p.popular;
          return (
            <article
              key={p.name}
              className={
                "relative flex flex-col overflow-hidden rounded-[22px] border p-6 " +
                (hi ? "border-transparent bg-[#ececec] text-[#0a0a0a]" : "border-border bg-surface")
              }
            >
              {hi && <div className="dot-map pointer-events-none absolute inset-0 opacity-60" aria-hidden />}
              <div className="relative flex items-center justify-between gap-2">
                <h3 className="text-lg font-bold">{p.name}</h3>
                {(p.badge || hi) && (
                  <span className={"shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold " + (hi ? "bg-[#0a0a0a] text-white" : "bg-accent/15 text-accent")}>
                    {p.badge ?? "Popüler"}
                  </span>
                )}
              </div>
              <p className="relative mt-5 text-[34px] font-bold leading-none tracking-tight tabular-nums">
                {p.priceUsd ? <Money usd={p.priceUsd} /> : "Ücretsiz"}
                {p.priceUsd ? <span className={"ml-1 text-base font-medium " + (hi ? "text-[#555]" : "text-muted")}>/ ay</span> : null}
              </p>
              <ul className={"relative mt-6 flex-1 divide-y text-[15px] " + (hi ? "divide-black/10" : "divide-border")}>
                {p.specs.map((s) => (
                  <li key={s} className="py-2.5">
                    {s}
                  </li>
                ))}
              </ul>
              <Link
                href={p.href}
                className={
                  "relative mt-6 inline-flex items-center justify-center rounded-xl px-4 py-3 text-[15px] font-semibold transition " +
                  (hi ? "bg-[#0a0a0a] text-white hover:bg-black" : "bg-surface-2 text-foreground ring-1 ring-border-2 hover:bg-[#1f1f23]")
                }
              >
                {p.cta}
              </Link>
            </article>
          );
        })}
      </div>
    </div>
  );
}
