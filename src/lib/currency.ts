import { getSetting } from "./settings";

let cached: { rate: number; at: number } | null = null;

/** USD/TRY kuru. Adminde sabit kur girildiyse onu, yoksa günlük açık kaynaklı kuru kullanır. */
export async function getTryRate(): Promise<number> {
  const manual = Number(await getSetting("currency.tryRate"));
  if (manual > 0) return manual;
  if (cached && Date.now() - cached.at < 6 * 3600_000) return cached.rate;
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", { next: { revalidate: 21600 } });
    const data = (await res.json()) as { rates?: { TRY?: number } };
    if (data.rates?.TRY) {
      cached = { rate: data.rates.TRY, at: Date.now() };
      return data.rates.TRY;
    }
  } catch {
    // kur servisine ulaşılamadı
  }
  return cached?.rate ?? 34;
}

export const formatUsd = (n: number | string) => "$" + Number(n).toFixed(2);
export const formatTry = (usd: number | string, rate: number) =>
  "≈ ₺" + Math.round(Number(usd) * rate).toLocaleString("tr-TR");

export const CYCLES = {
  monthly: { label: "Aylık", months: 1 },
  quarterly: { label: "3 Aylık", months: 3 },
  yearly: { label: "Yıllık", months: 12 },
} as const;
export type Cycle = keyof typeof CYCLES;

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}
