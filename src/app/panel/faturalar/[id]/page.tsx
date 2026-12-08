import { and, eq } from "drizzle-orm";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { PrintButton } from "@/components/print-button";
import { Badge, fmtDate } from "@/components/ui";
import { db } from "@/db";
import { coupons, invoices, products, services } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatTry, formatUsd, getTryRate } from "@/lib/currency";
import { getSetting } from "@/lib/settings";

export const metadata = { title: "Fatura" };

const CYCLE: Record<string, string> = { monthly: "Aylık", quarterly: "3 aylık", yearly: "Yıllık", trial: "Deneme" };

export default async function InvoiceDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ yazdir?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { yazdir } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [row] = await db
    .select({ i: invoices, product: products.name, cycle: services.billingCycle, domain: services.domain, sub: services.subdomain, coupon: coupons.code })
    .from(invoices)
    .leftJoin(services, eq(invoices.serviceId, services.id))
    .leftJoin(products, eq(services.productId, products.id))
    .leftJoin(coupons, eq(invoices.couponId, coupons.id))
    .where(and(eq(invoices.id, id), eq(invoices.userId, user.id)));
  if (!row) notFound();
  const { i } = row;
  const [siteName, rate] = await Promise.all([getSetting("site.name"), getTryRate()]);
  const tryRate = Number(i.tryRate ?? rate);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print mb-6 flex items-center justify-between gap-3">
        <Link href="/panel/faturalar" className="flex items-center gap-1.5 text-[14px] text-muted hover:text-foreground">
          <Icon name="arrow" className="h-4 w-4 rotate-180" /> Faturalar
        </Link>
        <PrintButton auto={yazdir === "1"} />
      </div>

      <article className="card-mc p-8 sm:p-10 print:border-0 print:bg-white print:p-0 print:text-black">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-border pb-8 print:border-neutral-300">
          <div className="flex items-center gap-3">
            <Image src="/logo.png" alt="" width={48} height={48} className="rounded-xl" />
            <div>
              <p className="text-[16px] font-semibold">{siteName || "Hova Nodes"}</p>
              <p className="text-sm text-muted print:text-neutral-600">Ödeme dökümü</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[16px] font-semibold">{i.number}</p>
            <div className="mt-2 flex justify-end print:hidden"><Badge status={i.status} /></div>
            <p className="mt-2 hidden text-sm print:block">{i.status === "paid" ? "Ödendi" : "Ödenmedi"}</p>
          </div>
        </header>

        <dl className="grid gap-6 py-8 text-[14px] sm:grid-cols-3">
          <div>
            <dt className="text-sm text-muted print:text-neutral-600">Müşteri</dt>
            <dd className="mt-1 font-medium">{user.name || "-"}</dd>
            <dd className="text-muted print:text-neutral-700">{user.email}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted print:text-neutral-600">Düzenlenme</dt>
            <dd className="mt-1 font-medium">{fmtDate(i.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted print:text-neutral-600">Ödeme</dt>
            <dd className="mt-1 font-medium">{i.paidAt ? fmtDate(i.paidAt) : "Bekliyor"}</dd>
          </div>
        </dl>

        <table className="w-full text-[14px]">
          <thead>
            <tr className="border-y border-border text-left text-sm text-muted print:border-neutral-300 print:text-neutral-600">
              <th className="py-3 font-medium">Açıklama</th>
              <th className="py-3 text-right font-medium">Tutar</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border print:border-neutral-300">
              <td className="py-4">
                <p className="font-medium">{row.product ?? "Hizmet"}</p>
                <p className="text-sm text-muted print:text-neutral-600">
                  {[row.cycle ? CYCLE[row.cycle] : null, row.sub ?? row.domain, row.coupon ? `Kupon: ${row.coupon}` : null].filter(Boolean).join(" · ")}
                </p>
              </td>
              <td className="py-4 text-right font-medium tabular-nums">{formatUsd(i.amountUsd)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td className="pt-5 text-right text-muted print:text-neutral-600">Toplam</td>
              <td className="pt-5 text-right text-[16px] font-semibold tabular-nums">{formatUsd(i.amountUsd)}</td>
            </tr>
            <tr>
              <td />
              <td className="pt-1 text-right text-sm text-muted print:text-neutral-600">yaklaşık {formatTry(i.amountUsd, tryRate)}</td>
            </tr>
          </tfoot>
        </table>

        <p className="mt-10 text-sm leading-relaxed text-muted print:text-neutral-600">
          Ödemeler Polar (Merchant of Record) aracılığıyla USD olarak alınır. Resmi fatura Polar tarafından e-posta adresine gönderilir; bu belge hesap
          hareketlerinin dökümüdür.
        </p>
      </article>
    </div>
  );
}
