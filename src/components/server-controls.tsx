"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { backupAction, backupDownload, getUploadUrl, powerAction } from "@/app/panel/hizmet/[id]/actions";
import { acceptEula, fileDownload } from "@/app/panel/hizmet/[id]/panel-actions";
import { ActionForm } from "./action-form";
import { btnDanger, btnGhost, btnPrimary, inputCls } from "./ui";
import { EULA_URL } from "@/lib/eula-url";

type Stats = { state: string; memory: number; cpu: number; disk: number };

/** Canlı konsol: Wings websocket'ine doğrudan bağlanır. */
export function ServerConsole({ serviceId, minecraft = false }: { serviceId: string; minecraft?: boolean }) {
  const [lines, setLines] = useState<string[]>([]);
  const [eula, setEula] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [status, setStatus] = useState("Bağlanıyor...");
  const [cmd, setCmd] = useState("");
  const ws = useRef<WebSocket | null>(null);
  const box = useRef<HTMLPreElement>(null);

  useEffect(() => {
    let closed = false;
    let fails = 0; // art arda başarısız bağlantı sayısı
    async function auth(socket: WebSocket) {
      const r = await fetch(`/api/servers/${serviceId}/ws`);
      if (!r.ok) return setStatus("Konsola bağlanılamadı");
      const { token } = (await r.json()) as { token: string };
      socket.send(JSON.stringify({ event: "auth", args: [token] }));
    }
    async function connect() {
      // İlk denemeler başarısızsa sunucunun yeri (node) değişmiş olabilir: sunucudan eşitlemesini iste.
      const r = await fetch(`/api/servers/${serviceId}/ws${fails === 2 ? "?resync=1" : ""}`);
      if (!r.ok) return setStatus("Konsola bağlanılamadı");
      const { token, socket } = (await r.json()) as { token: string; socket: string };
      const s = new WebSocket(socket);
      ws.current = s;
      s.onopen = () => s.send(JSON.stringify({ event: "auth", args: [token] }));
      s.onmessage = (e) => {
        const msg = JSON.parse(e.data) as { event: string; args?: string[] };
        if (msg.event === "auth success") {
          fails = 0;
          setStatus("Bağlı");
          s.send(JSON.stringify({ event: "send logs", args: [null] }));
          s.send(JSON.stringify({ event: "send stats", args: [null] }));
        } else if (msg.event === "console output" && msg.args) {
          // ANSI renk kodlarını temizle
          const line = msg.args[0].replace(/\u001b\[[0-9;]*m/g, "");
          if (/agree to the EULA|eula\.txt/i.test(line)) setEula(true);
          setLines((l) => [...l.slice(-500), line]);
        } else if (msg.event === "stats" && msg.args) {
          const d = JSON.parse(msg.args[0]) as { state: string; memory_bytes: number; cpu_absolute: number; disk_bytes: number };
          setStats({ state: d.state, memory: d.memory_bytes, cpu: d.cpu_absolute, disk: d.disk_bytes });
        } else if (msg.event === "status" && msg.args) {
          setStats((st) => (st ? { ...st, state: msg.args![0] } : st));
        } else if (msg.event === "token expiring" || msg.event === "token expired") {
          auth(s);
        }
      };
      s.onclose = () => {
        if (!closed) {
          fails++;
          setStatus(
            fails >= 4
              ? "Konsol sunucuya ulaşamıyor. Sunucu yeni bir node'a taşındıysa birkaç dakika içinde düzelir; sürerse destek talebi aç."
              : "Bağlantı koptu, yeniden bağlanıyor...",
          );
          setTimeout(connect, Math.min(3000 * fails, 30000));
        }
      };
    }
    connect();
    return () => {
      closed = true;
      ws.current?.close();
    };
  }, [serviceId]);

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [lines]);

  const mb = (b: number) => (b / 1024 / 1024).toFixed(0) + " MB";
  return (
    <div className="space-y-3">
      {minecraft && eula && (
        <ActionForm action={acceptEula} submit="Kabul et ve başlat" className="flex flex-wrap items-center gap-3 rounded-xl border border-gold/35 bg-gold/[0.06] px-4 py-3 text-[14px]" resetOnSuccess={false}>
          <input type="hidden" name="serviceId" value={serviceId} />
          <input type="hidden" name="start" value="on" />
          <label className="flex min-w-0 flex-1 items-center gap-2.5">
            <input type="checkbox" name="agree" required className="h-4 w-4 accent-[#4fd1a1]" />
            <span>
              Sunucu açılmak için <a href={EULA_URL} target="_blank" rel="noreferrer" className="text-accent hover:underline">Minecraft EULA</a> onayını bekliyor. Okudum, kabul ediyorum.
            </span>
          </label>
        </ActionForm>
      )}
      <div className="flex h-5 flex-wrap gap-x-4 overflow-hidden text-[13px] tabular-nums text-muted">
        <span className="w-[16rem] truncate">Konsol: {status}</span>
        {stats && (
          <>
            <span>Durum: {stats.state}</span>
            <span>CPU: %{stats.cpu.toFixed(0)}</span>
            <span>RAM: {mb(stats.memory)}</span>
            <span>Disk: {mb(stats.disk)}</span>
          </>
        )}
      </div>
      <pre ref={box} className="h-[28rem] overflow-y-auto whitespace-pre-wrap break-all rounded-xl border border-border bg-[#08090a] p-4 font-mono text-[12px] leading-5 text-[#d4d4d8]">
        {lines.join("\n") || "Konsol çıktısı burada görünecek."}
      </pre>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!cmd.trim()) return;
          ws.current?.send(JSON.stringify({ event: "send command", args: [cmd] }));
          setCmd("");
        }}
        className="flex gap-2"
      >
        <input value={cmd} onChange={(e) => setCmd(e.target.value)} placeholder="Komut yaz (örn. say merhaba)" className={inputCls} />
        <button className={btnPrimary}>Gönder</button>
      </form>
    </div>
  );
}

export function PowerButtons({ serviceId }: { serviceId: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const run = (signal: "start" | "stop" | "restart" | "kill") =>
    start(async () => {
      const r = await powerAction(serviceId, signal);
      setMsg(r.ok ?? r.error ?? "");
    });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button disabled={pending} onClick={() => run("start")} className={btnPrimary}>Başlat</button>
      <button disabled={pending} onClick={() => run("restart")} className={btnGhost}>Yeniden başlat</button>
      <button disabled={pending} onClick={() => run("stop")} className={btnGhost}>Durdur</button>
      <button disabled={pending} onClick={() => run("kill")} className={btnDanger}>Zorla kapat</button>
      {msg && <span className="text-sm text-muted">{msg}</span>}
    </div>
  );
}

export function UploadButton({ serviceId, dir }: { serviceId: string; dir: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <label className={btnGhost + " cursor-pointer"}>
      {pending ? "Yükleniyor..." : "Dosya yükle"}
      <input
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (!files?.length) return;
          start(async () => {
            const url = await getUploadUrl(serviceId);
            if (!url) return setMsg("Yükleme linki alınamadı");
            const fd = new FormData();
            for (const f of Array.from(files)) fd.append("files", f);
            const r = await fetch(`${url}&directory=${encodeURIComponent(dir)}`, { method: "POST", body: fd });
            setMsg(r.ok ? "Yüklendi, sayfayı yenileyin" : "Yükleme başarısız");
          });
        }}
      />
      {msg && <span className="ml-2 text-xs text-muted">{msg}</span>}
    </label>
  );
}

/** Dosya ya da yedek için tek kullanımlık indirme linki alır ve indirir. */
export function DownloadButton({ serviceId, file, backup, label = "İndir" }: { serviceId: string; file?: string; backup?: string; label?: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  return (
    <button
      type="button"
      disabled={pending}
      className="btn-xs"
      onClick={() =>
        start(async () => {
          const url = backup ? await backupDownload(serviceId, backup) : await fileDownload(serviceId, file ?? "");
          if (url) window.location.href = url;
          else setErr("Link alınamadı");
        })
      }
    >
      {pending ? "Hazırlanıyor..." : err || label}
    </button>
  );
}

export function NewBackupButton({ serviceId }: { serviceId: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <span className="flex items-center gap-2">
      {msg && <span className="text-sm text-muted">{msg}</span>}
      <button disabled={pending} className={btnGhost} onClick={() => start(async () => {
        const r = await backupAction(serviceId);
        setMsg(r.ok ?? r.error ?? "");
        if (r.ok) setTimeout(() => window.location.reload(), 1500);
      })}>
        {pending ? "Alınıyor..." : "Yeni yedek al"}
      </button>
    </span>
  );
}
