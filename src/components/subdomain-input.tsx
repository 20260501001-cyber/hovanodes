"use client";

import { useEffect, useState } from "react";
import { inputCls } from "./ui";

/** Bağlantı adresi: isim + alan adı soneki, canlı uygunluk kontrolü. */
export function SubdomainInput({ domain, defaultValue = "", required }: { domain: string; defaultValue?: string; required?: boolean }) {
  const [name, setName] = useState(defaultValue);
  const [result, setResult] = useState<{ name: string; ok: boolean; msg: string } | null>(null);
  useEffect(() => {
    if (!name || name === defaultValue) return;
    const t = setTimeout(async () => {
      const r = await fetch(`/api/subdomain/check?name=${encodeURIComponent(name)}`);
      const d = (await r.json()) as { available?: boolean; reason?: string | null };
      setResult({ name, ok: !!d.available, msg: d.available ? "Bu bağlantı adresi kullanılabilir!" : d.reason ?? "Kullanılamaz" });
    }, 400);
    return () => clearTimeout(t);
  }, [name, defaultValue]);
  const state = result?.name === name ? result : null;
  return (
    <div>
      <div className="flex items-stretch overflow-hidden rounded-lg border border-border bg-background focus-within:border-accent-3">
        <input
          name="subdomain"
          value={name}
          required={required}
          onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
          placeholder="sunucum"
          className={inputCls + " border-0 bg-transparent font-semibold"}
          maxLength={30}
        />
        <span className="flex items-center whitespace-nowrap bg-accent-2/15 px-3 font-mono text-sm text-accent">.{domain}</span>
      </div>
      {state && <p className={"mt-1.5 text-xs " + (state.ok ? "text-accent" : "text-red-400")}>{state.ok ? "✔ " : "✖ "}{state.msg}</p>}
    </div>
  );
}
