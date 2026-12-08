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
        <p className="max-w-xl text-[16px] leading-relaxed text-muted">{CAT_NOTE[tab]}</p>
        <div className="flex max-w-full gap-1 overflow-x-auto rounded-xl border border-border bg-surface p-1" role="tablist">
          {keys.map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={"h-8 shrink-0 whitespace-nowrap rounded-lg px-3.5 text-[14px] font-medium transition " + (tab === k ? "bg-surface-2 text-foreground ring-1 ring-border-2" : "text-muted hover:text-foreground")}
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
                "relative flex flex-col rounded-3xl border bg-surface p-5 " + (hi ? "border-accent/50" : "border-border")
              }
            >
              <div className="relative flex items-center justify-between gap-2">
                <h3 className="text-[16px] font-semibold">{p.name}</h3>
                {(p.badge || hi) && (
                  <span className={"shrink-0 whitespace-nowrap rounded-full border border-accent/30 px-2 py-0.5 text-[12px] font-medium text-accent"}>
                    {p.badge ?? "Popüler"}
                  </span>
                )}
              </div>
              <p className="relative mt-4 text-[28px] font-semibold leading-none tracking-tight tabular-nums">
                {p.priceUsd ? <Money usd={p.priceUsd} /> : "Ücretsiz"}
                {p.priceUsd ? <span className="ml-1 text-[14px] font-normal text-faint">/ ay</span> : null}
              </p>
              <ul className="relative mt-5 flex-1 divide-y divide-border text-[14px] text-muted">
                {p.specs.map((s) => (
                  <li key={s} className="py-2">
                    {s}
                  </li>
                ))}
              </ul>
              <Link
                href={p.href}
                className={
                  "relative mt-5 " + (hi ? "btn-mc" : "btn-mc-ghost")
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
