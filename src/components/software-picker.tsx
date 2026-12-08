"use client";

import { useState } from "react";
import { FAMILIES, supportsVersion } from "@/lib/software-shared";
import { Field, Select } from "./ui";

type Sw = { id: string; name: string; family: string; description: string | null; versionVariable: string | null };

/** Sipariş, ücretsiz ve deneme formlarında sunucu yazılımı ve oyun sürümü seçimi. */
export function SoftwarePicker({
  list,
  defaultId,
  versions = [],
  title = "Sunucu yazılımı",
  compact = false,
}: {
  list: Sw[];
  defaultId: string | null;
  versions?: string[];
  title?: string;
  compact?: boolean;
}) {
  const [selected, setSelected] = useState(defaultId ?? list[0]?.id ?? null);
  if (!list.length) return null;
  const current = list.find((s) => s.id === selected);
  const groups = Object.keys(FAMILIES)
    .map((f) => [f, list.filter((s) => (FAMILIES[s.family] ? s.family : "other") === f)] as const)
    .filter(([, items]) => items.length);
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="text-[15px] font-semibold">{title}</legend>
        <p className="mt-1 text-sm text-muted">Sunucun bu yazılımla kurulur. Sonradan panelden değiştirebilirsin.</p>
        <div className="mt-4 space-y-4">
          {groups.map(([f, items]) => (
            <div key={f}>
              {groups.length > 1 && <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-faint">{FAMILIES[f]}</p>}
              <div className={compact ? "grid gap-2 sm:grid-cols-2" : "grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3"}>
                {items.map((s) => (
                  <label
                    key={s.id}
                    className="cursor-pointer rounded-2xl border border-border bg-panel px-4 py-3 transition hover:border-border-2 has-[:checked]:border-accent has-[:checked]:bg-accent/[0.06]"
                  >
                    <input type="radio" name="software" value={s.id} checked={selected === s.id} onChange={() => setSelected(s.id)} className="sr-only" />
                    <span className="block text-[15px] font-semibold">{s.name}</span>
                    {s.description && <span className="mt-0.5 block text-[13px] leading-snug text-muted">{s.description}</span>}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </fieldset>
      {versions.length > 0 &&
        (supportsVersion(current) ? (
          <div className={compact ? "" : "max-w-sm"}>
            <Field label="Minecraft sürümü" hint="Oyuncuların bağlanacağı sürüm. Sonradan panelden değiştirebilirsin.">
              <Select name="gameVersion" defaultValue="latest">
                <option value="latest">En son sürüm ({versions[0]})</option>
                {versions.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </Select>
            </Field>
          </div>
        ) : (
          current && <p className="text-sm text-muted">{current.name} her zaman en son sürümle kurulur.</p>
        ))}
    </div>
  );
}
