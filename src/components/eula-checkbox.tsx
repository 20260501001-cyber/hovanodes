import { EULA_URL } from "@/lib/eula-url";

/** Minecraft EULA onay kutusu. Mojang sunucunun çalışması için bu onayı şart koşar. */
export function EulaCheckbox() {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-panel px-4 py-3.5 text-sm leading-relaxed has-[:checked]:border-accent">
      <input type="checkbox" name="eula" required className="mt-0.5 h-4 w-4 shrink-0 accent-[#4fd1a1]" />
      <span className="text-muted">
        <a href={EULA_URL} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">Minecraft Son Kullanıcı Lisans Sözleşmesi&apos;ni (EULA)</a> okudum ve
        kabul ediyorum. Sunucu ilk açılışta bu onayla başlatılır.
      </span>
    </label>
  );
}
