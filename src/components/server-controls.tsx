"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { backupAction, backupDownload, getUploadUrl, powerAction } from "@/app/panel/hizmet/[id]/actions";
import { btnDanger, btnGhost, btnPrimary, inputCls } from "./ui";

type Stats = { state: string; memory: number; cpu: number; disk: number };

/** Canlı konsol: Wings websocket'ine doğrudan bağlanır. */
export function ServerConsole({ serviceId }: { serviceId: string }) {
  const [lines, setLines] = useState<string[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [status, setStatus] = useState("Bağlanıyor...");
  const [cmd, setCmd] = useState("");
  const ws = useRef<WebSocket | null>(null);
  const box = useRef<HTMLPreElement>(null);

  useEffect(() => {
    let closed = false;
    async function auth(socket: WebSocket) {
      const r = await fetch(`/api/servers/${serviceId}/ws`);
      if (!r.ok) return setStatus("Konsola bağlanılamadı");
      const { token } = (await r.json()) as { token: string };
      socket.send(JSON.stringify({ event: "auth", args: [token] }));
    }
    async function connect() {
      const r = await fetch(`/api/servers/${serviceId}/ws`);
      if (!r.ok) return setStatus("Konsola bağlanılamadı");
      const { token, socket } = (await r.json()) as { token: string; socket: string };
      const s = new WebSocket(socket);
      ws.current = s;
      s.onopen = () => s.send(JSON.stringify({ event: "auth", args: [token] }));
      s.onmessage = (e) => {
        const msg = JSON.parse(e.data) as { event: string; args?: string[] };
        if (msg.event === "auth success") {
          setStatus("Bağlı");
          s.send(JSON.stringify({ event: "send logs", args: [null] }));
          s.send(JSON.stringify({ event: "send stats", args: [null] }));
        } else if (msg.event === "console output" && msg.args) {
          // ANSI renk kodlarını temizle
          const line = msg.args[0].replace(/\u001b\[[0-9;]*m/g, "");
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
          setStatus("Bağlantı koptu, yeniden bağlanıyor...");
          setTimeout(connect, 3000);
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
      <div className="flex flex-wrap gap-4 text-sm text-muted">
        <span>Konsol: {status}</span>
        {stats && (
          <>
            <span>Durum: {stats.state}</span>
            <span>CPU: %{stats.cpu.toFixed(0)}</span>
            <span>RAM: {mb(stats.memory)}</span>
            <span>Disk: {mb(stats.disk)}</span>
          </>
        )}
      </div>
      <pre ref={box} className="h-80 overflow-y-auto rounded-lg border border-border bg-black p-4 font-mono text-xs leading-5">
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

export function BackupButtons({ serviceId, backups }: { serviceId: string; backups: { uuid: string; name: string; done: boolean }[] }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <div className="space-y-3">
      <button
        disabled={pending}
        className={btnGhost}
        onClick={() => start(async () => setMsg((await backupAction(serviceId)).ok ?? "Yedek alınamadı"))}
      >
        Yeni yedek al
      </button>
      {msg && <span className="ml-2 text-sm text-muted">{msg}</span>}
      <ul className="space-y-1 text-sm">
        {backups.map((b) => (
          <li key={b.uuid} className="flex items-center justify-between">
            <span>{b.name}</span>
            {b.done ? (
              <button
                className="text-muted underline"
                onClick={() =>
                  start(async () => {
                    const url = await backupDownload(serviceId, b.uuid);
                    if (url) window.location.href = url;
                  })
                }
              >
                İndir
              </button>
            ) : (
              <span className="text-muted">Hazırlanıyor</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
