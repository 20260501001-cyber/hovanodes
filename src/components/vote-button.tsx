"use client";

import { useState, useTransition } from "react";
import { voteServer } from "@/app/sunucular/actions";

export function VoteButton({ serviceId }: { serviceId: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <div className="flex items-center gap-3">
      <button disabled={pending} className="btn-mc" onClick={() => start(async () => { const r = await voteServer(serviceId); setMsg(r.ok ?? r.error ?? ""); })}>
        ▲ Oy ver
      </button>
      {msg && <span className="text-sm text-muted">{msg}</span>}
    </div>
  );
}

export function CopyAddress({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="btn-mc-ghost font-mono"
      onClick={() => {
        navigator.clipboard.writeText(address);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? "Kopyalandı ✔" : address}
    </button>
  );
}
