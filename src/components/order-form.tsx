import { placeOrder } from "@/app/panel/actions";
import { ActionForm } from "@/components/action-form";
import { SubdomainInput } from "@/components/subdomain-input";
import { Field, Input } from "@/components/ui";
import type { products } from "@/db/schema";
import { specsOf } from "@/lib/catalog";
import { CYCLES, formatTry, formatUsd, type Cycle } from "@/lib/currency";
import type { Software } from "@/lib/software";
import { Icon } from "./icons";
import { EulaCheckbox } from "./eula-checkbox";
import { SoftwarePicker } from "./software-picker";

type Product = typeof products.$inferSelect;

/** Sipariş yapılandırma: dönem seçimi, adres, kupon. Hem genel sipariş sayfasında hem panel marketinde kullanılır. */
export function OrderForm({
  product,
  rate,
  domain,
  loggedIn,
  software = [],
  defaultSoftware = null,
  versions = [],
}: {
  product: Product;
  rate: number;
  domain: string | null;
  loggedIn: boolean;
  software?: Software[];
  defaultSoftware?: string | null;
  versions?: string[];
}) {
  const cycles = (Object.keys(CYCLES) as Cycle[]).filter((c) => product.pricesUsd[c] && product.polarProductIds[c]);
  const monthly = product.pricesUsd.monthly;
  const outOfStock = product.stock !== null && product.stock <= 0;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="card-mc p-6 sm:p-8">
        {cycles.length === 0 || outOfStock ? (
          <div className="py-10 text-center">
            <p className="text-[16px] font-semibold">{outOfStock ? "Bu paket şu an stokta yok" : "Bu paket şu an satışta değil"}</p>
            <p className="mt-2 text-[14px] text-muted">Kısa süre içinde yeniden açılacak. Diğer paketlere göz atabilirsin.</p>
          </div>
        ) : (
          <ActionForm action={placeOrder} submit={loggedIn ? "Ödemeye geç" : "Giriş yap ve devam et"} buttonClass="btn-mc w-full !h-10 !text-[14px]" className="space-y-7">
            <input type="hidden" name="slug" value={product.slug} />
            <fieldset>
              <legend className="text-[14px] font-semibold">Ödeme dönemi</legend>
              <p className="mt-1 text-sm text-muted">Uzun dönem seçersen aylık maliyetin düşer. İstediğin zaman iptal edebilirsin.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {cycles.map((c, i) => {
                  const price = product.pricesUsd[c]!;
                  const perMonth = price / CYCLES[c].months;
                  const save = monthly && CYCLES[c].months > 1 ? Math.round((1 - perMonth / monthly) * 100) : 0;
                  return (
                    <label
                      key={c}
                      className="relative cursor-pointer rounded-2xl border border-border bg-panel p-4 transition hover:border-border-2 has-[:checked]:border-accent has-[:checked]:bg-accent/[0.06]"
                    >
                      <input type="radio" name="cycle" value={c} defaultChecked={i === 0} className="peer sr-only" />
                      <span className="flex items-center justify-between">
                        <span className="text-sm font-semibold">{CYCLES[c].label}</span>
                        {save > 0 && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[12px] font-semibold text-accent">%{save} tasarruf</span>}
                      </span>
                      <span className="mt-2 block text-[16px] font-semibold">{formatUsd(price)}</span>
                      <span className="block text-[13px] text-muted">yaklaşık {formatTry(price, rate)}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <SoftwarePicker list={software.map(({ id, name, family, description, versionVariable }) => ({ id, name, family, description, versionVariable }))} defaultId={defaultSoftware} versions={versions} />

            {domain && (
              <Field label="Bağlantı adresi" hint="Oyuncuların sunucuna bu adresle bağlanır. Sonradan panelden değiştirebilirsin.">
                <SubdomainInput domain={domain} required />
              </Field>
            )}
            {product.category === "web_hosting" && (
              <Field label="Alan adı" hint="Kurulumdan sonra alan adının DNS kayıtlarını bize yönlendirmen gerekir. Adımları panelde gösteriyoruz.">
                <Input name="domain" placeholder="siteniz.com" required />
              </Field>
            )}
            {product.category === "minecraft" && <EulaCheckbox />}
            <Field label="Kupon kodu" hint="Varsa yaz, indirim ödeme sayfasında uygulanır.">
              <Input name="coupon" placeholder="ORNEK10" className="uppercase" />
            </Field>
          </ActionForm>
        )}
      </section>

      <aside className="space-y-4">
        <div className="card-mc p-6">
          <p className="text-sm text-muted">Seçtiğin paket</p>
          <p className="mt-1 text-[16px] font-semibold">{product.name}</p>
          {product.description && <p className="mt-2 text-[14px] leading-relaxed text-muted">{product.description}</p>}
          <ul className="mt-5 space-y-2.5 border-t border-border pt-5">
            {specsOf(product).map((s) => (
              <li key={s} className="flex items-center gap-2.5 text-[14px]">
                <Icon name="check" className="h-4 w-4 text-accent" /> {s}
              </li>
            ))}
          </ul>
        </div>
        <div className="card-mc space-y-3 p-6 text-sm leading-relaxed text-muted">
          <p className="flex gap-2.5"><Icon name="lock" className="mt-0.5 h-4 w-4 shrink-0" /> Ödeme Polar&apos;ın güvenli sayfasında USD olarak alınır. Kart bilgin bize ulaşmaz.</p>
          <p className="flex gap-2.5"><Icon name="bolt" className="mt-0.5 h-4 w-4 shrink-0" /> Ödeme onaylanınca hizmetin otomatik kurulur, genelde bir dakikadan kısa sürer.</p>
          <p className="flex gap-2.5"><Icon name="receipt" className="mt-0.5 h-4 w-4 shrink-0" /> İlk siparişte 3 gün içinde koşulsuz iade.</p>
        </div>
      </aside>
    </div>
  );
}
