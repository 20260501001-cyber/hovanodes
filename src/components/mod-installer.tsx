"use client";

import { useState, useTransition } from "react";
import { installModAction, searchModsAction, wakeAction } from "@/app/panel/hizmet/[id]/actions";
import type { ModHit } from "@/lib/modrinth";
import { inputCls } from "./ui";

const LOADER_OPTIONS = [
  ["paper", "Paper / Spigot / Purpur (eklenti)"],
  ["fabric", "Fabric (mod)"],
  ["forge", "Forge (mod)"],
  ["neoforge", "NeoForge (mod)"],
] as const;

export function ModInstaller({ serviceId }: { serviceId: string }) {
  const [q, setQ] = useState("");
  const [loader, setLoader] = useState("paper");
  const [version, setVersion] = useState("1.21.4");
  const [hits, setHits] = useState<ModHit[]>([]);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  const search = () =>
    start(async () => {
      const r = await searchModsAction(q, loader, version);
      setHits(r.hits ?? []);
      setMsg(r.error ?? (r.hits?.length ? "" : "Sonuç yok."));
    });

  return (
    <div className="space-y-4">
      <form
        className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="EssentialsX, LuckPerms, Sodium..." className={inputCls} />
        <select value={loader} onChange={(e) => setLoader(e.target.value)} className={inputCls}>
          {LOADER_OPTIONS.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.21.4" className={inputCls + " sm:w-28"} />
        <button disabled={pending} className="btn-mc">Ara</button>
      </form>
      {msg && <p className="text-sm text-muted">{msg}</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {hits.map((h) => (
          <li key={h.project_id} className="flex gap-3 rounded-lg border border-border bg-background/50 p-3">
            {h.icon_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={h.icon_url} alt="" width={40} height={40} className="h-10 w-10 rounded" loading="lazy" />
            ) : (
              <div className="h-10 w-10 rounded bg-surface-2" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{h.title}</p>
              <p className="line-clamp-2 text-xs text-muted">{h.description}</p>
              <p className="mt-1 text-[11px] text-muted">{h.downloads.toLocaleString("tr-TR")} indirme</p>
            </div>
            <button
              disabled={pending}
              className="btn-mc-ghost self-center px-3 py-1.5 text-xs"
              onClick={() =>
                start(async () => {
                  const r = await installModAction(serviceId, h.project_id, loader, version);
                  setMsg(r.ok ?? r.error ?? "");
                })
              }
            >
              Kur
            </button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">Kaynak: Modrinth. Kurulan dosya plugins veya mods klasörüne iner; etkinleşmesi için sunucuyu yeniden başlatın.</p>
    </div>
  );
}

export function WakeButton({ serviceId }: { serviceId: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <div className="flex items-center gap-3">
      <button
        disabled={pending}
        className="btn-mc"
        onClick={() => start(async () => setMsg((await wakeAction(serviceId)).ok ?? "Uyandırılamadı"))}
      >
        Sunucuyu uyandır
      </button>
      {msg && <span className="text-sm text-muted">{msg}</span>}
    </div>
  );
}
