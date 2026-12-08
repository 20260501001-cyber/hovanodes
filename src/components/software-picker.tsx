import { FAMILIES, type Software } from "@/lib/software";

/** Sipariş, ücretsiz ve deneme formlarında sunucu yazılımı seçimi. */
export function SoftwarePicker({ list, defaultId, title = "Sunucu yazılımı", compact = false }: { list: Software[]; defaultId: string | null; title?: string; compact?: boolean }) {
  if (!list.length) return null;
  const groups = Object.keys(FAMILIES)
    .map((f) => [f, list.filter((s) => (FAMILIES[s.family] ? s.family : "other") === f)] as const)
    .filter(([, items]) => items.length);
  return (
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
                  <input type="radio" name="software" value={s.id} defaultChecked={s.id === defaultId} className="sr-only" />
                  <span className="block text-[15px] font-semibold">{s.name}</span>
                  {s.description && <span className="mt-0.5 block text-[13px] leading-snug text-muted">{s.description}</span>}
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
