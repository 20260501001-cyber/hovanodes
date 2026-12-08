"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";

type Currency = "TRY" | "USD";
const Ctx = createContext<{ currency: Currency; rate: number; setCurrency: (c: Currency) => void }>({
  currency: "TRY",
  rate: 34,
  setCurrency: () => {},
});

const listeners = new Set<() => void>();
function subscribe(l: () => void) {
  listeners.add(l);
  window.addEventListener("storage", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", l);
  };
}

export function CurrencyProvider({ rate, children }: { rate: number; children: ReactNode }) {
  // Sunucuda TRY, tarayıcıda kayıtlı tercih (hydration uyumlu)
  const currency = useSyncExternalStore<Currency>(
    subscribe,
    () => (localStorage.getItem("hova_currency") === "USD" ? "USD" : "TRY"),
    () => "TRY",
  );
  const setCurrency = (c: Currency) => {
    localStorage.setItem("hova_currency", c);
    listeners.forEach((l) => l());
  };
  return <Ctx.Provider value={{ currency, rate, setCurrency }}>{children}</Ctx.Provider>;
}

export function CurrencySwitch() {
  const { currency, setCurrency } = useContext(Ctx);
  return (
    <div className="flex overflow-hidden rounded-md border border-border-2 text-xs font-semibold" role="group" aria-label="Para birimi">
      {(["TRY", "USD"] as const).map((c) => (
        <button
          key={c}
          onClick={() => setCurrency(c)}
          className={"px-2.5 py-1.5 " + (currency === c ? "bg-accent-2 text-accent-ink" : "text-muted hover:text-foreground")}
          aria-pressed={currency === c}
        >
          {c === "TRY" ? "₺ TRY" : "$ USD"}
        </button>
      ))}
    </div>
  );
}

/** USD tutarı seçili para biriminde gösterir. TRY seçiliyse yaklaşık TL. */
export function Money({ usd, suffix }: { usd: number; suffix?: string }) {
  const { currency, rate } = useContext(Ctx);
  if (usd === 0) return <>0 ₺</>;
  const text =
    currency === "USD" ? "$" + usd.toFixed(2) : Math.round(usd * rate).toLocaleString("tr-TR") + " ₺";
  return (
    <>
      {text}
      {suffix && <span className="text-base font-normal text-muted">{suffix}</span>}
    </>
  );
}
