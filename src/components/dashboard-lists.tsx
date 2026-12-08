"use client";

import Link from "next/link";
import { useState } from "react";
import { Money } from "./currency";
import { Icon } from "./icons";

export type ServiceRow = {
  id: string;
  name: string;
  category: string;
  status: string;
  sleeping: boolean;
  address: string | null;
  priceUsd: number;
  cycle: string | null;
  isFree: boolean;
  reason: string | null;
  createdAt: string;
};

export type InvoiceRow = { id: string; number: string; amountUsd: number; status: string; date: string };

const STATUS_LINE: Record<string, [string, string]> = {
  active: ["Çalışıyor", "text-accent"],
  pending: ["Ödeme bekleniyor", "text-gold"],
  provisioning: ["Kuruluyor, birkaç dakika sürebilir", "text-gold"],
  suspended: ["Askıya alındı", "text-gold"],
  failed: ["Kurulum başarısız, destekle iletişime geç", "text-redstone"],
};
const CYCLE: Record<string, string> = { monthly: "/ay", quarterly: "/3 ay", yearly: "/yıl", trial: " deneme" };
const THUMB: Record<string, string> = { minecraft: "thumb-grass", discord_bot: "thumb-bot", web_hosting: "thumb-web", afk: "thumb-afk" };
const THUMB_ICON = { discord_bot: "bot", web_hosting: "globe", afk: "bot" } as const;

const select =
  "h-12 rounded-2xl border border-border bg-background/50 px-4 text-[15px] outline-none focus:border-border-2 [&>option]:bg-surface-2";

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-2xl border border-border bg-background/50 px-4 focus-within:border-border-2">
      <Icon name="search" className="h-[18px] w-[18px] shrink-0 text-muted" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" />
    </label>
  );
}

export function ServiceList({ rows }: { rows: ServiceRow[] }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState<"new" | "old" | "price">("new");
  const tr = (s: string) => s.toLocaleLowerCase("tr");
  const list = rows
    .filter((r) => (!status || r.status === status) && (!q || tr(r.name + " " + (r.address ?? "")).includes(tr(q))))
    .sort((a, b) => (sort === "price" ? b.priceUsd - a.priceUsd : sort === "old" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)));

  return (
    <>
      <div className="flex flex-wrap gap-2.5">
        <SearchBox value={q} onChange={setQ} placeholder="Ara" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={select} aria-label="Durum">
          <option value="">Tüm durumlar</option>
          <option value="active">Çalışan</option>
          <option value="provisioning">Kurulan</option>
          <option value="pending">Ödeme bekleyen</option>
          <option value="suspended">Askıda</option>
          <option value="failed">Hatalı</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className={select} aria-label="Sırala">
          <option value="new">En yeni</option>
          <option value="old">En eski</option>
          <option value="price">Fiyat</option>
        </select>
      </div>
      <ul className="mt-4 space-y-2">
        {list.length === 0 && <li className="py-10 text-center text-[15px] text-muted">{rows.length ? "Eşleşen hizmet yok." : "Henüz hizmetin yok."}</li>}
        {list.map((r) => {
          const [line, color] = r.sleeping ? ["Uykuda, oyuncu girince uyandır", "text-diamond"] : (STATUS_LINE[r.status] ?? [r.status, "text-muted"]);
          const dot = r.status === "active" ? (r.sleeping ? "bg-diamond" : "bg-accent") : r.status === "failed" ? "bg-redstone" : "bg-gold";
          return (
            <li key={r.id}>
              <Link href={`/panel/hizmet/${r.id}`} className="row-item">
                <span className={"relative h-12 w-12 shrink-0 rounded-[14px] " + (THUMB[r.category] ?? "bg-surface-2")}>
                  {r.category !== "minecraft" && (
                    <Icon name={THUMB_ICON[r.category as keyof typeof THUMB_ICON] ?? "server"} className="absolute inset-0 m-auto h-5 w-5 text-white/90" />
                  )}
                  <span className={"absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full border-[3px] border-surface " + dot} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{r.name}</span>
                  <span className={"block truncate text-[14px] " + color}>
                    {r.status === "active" && r.address && !r.sleeping ? <span className="font-mono text-[13px] text-muted">{r.address}</span> : line}
                  </span>
                </span>
                <span className="shrink-0 text-right text-[16px] font-semibold tabular-nums">
                  {r.isFree ? (
                    <span className="text-accent">Ücretsiz</span>
                  ) : (
                    <>
                      <Money usd={r.priceUsd} />
                      <span className="text-[14px] font-normal text-muted"> {CYCLE[r.cycle ?? "monthly"] ?? ""}</span>
                    </>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function InvoiceList({ rows }: { rows: InvoiceRow[] }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const list = rows.filter((r) => (!status || r.status === status) && (!q || r.number.toLowerCase().includes(q.toLowerCase())));
  const STATUS: Record<string, string> = { paid: "ödendi", unpaid: "ödenmedi", cancelled: "iptal", refunded: "iade edildi" };
  return (
    <>
      <div className="flex flex-wrap gap-2.5">
        <SearchBox value={q} onChange={setQ} placeholder="Faturalarda ara" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={select} aria-label="Durum">
          <option value="">Tüm durumlar</option>
          <option value="paid">Ödenen</option>
          <option value="unpaid">Ödenmeyen</option>
        </select>
      </div>
      <ul className="mt-4 space-y-2">
        {list.length === 0 && <li className="py-10 text-center text-[15px] text-muted">{rows.length ? "Eşleşen fatura yok." : "Henüz faturan yok."}</li>}
        {list.map((r) => (
          <li key={r.id} className="row-item">
            <span className="min-w-0 flex-1">
              <Link href={`/panel/faturalar/${r.id}`} className="block text-[16px] font-semibold text-link hover:underline">
                {r.number}
              </Link>
              <span className="block truncate text-[14px] text-foreground/80">
                <Money usd={r.amountUsd} />, {STATUS[r.status] ?? r.status}
                <span className="text-muted"> · {r.date}</span>
              </span>
            </span>
            {r.status === "unpaid" ? (
              <Link href="/panel/faturalar" className="btn-mc !rounded-xl !px-3.5 !py-2 text-sm">Öde</Link>
            ) : (
              <Link href={`/panel/faturalar/${r.id}?yazdir=1`} className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-[14px] text-muted hover:bg-white/5 hover:text-foreground">
                <Icon name="download" className="h-4 w-4" /> PDF
              </Link>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
