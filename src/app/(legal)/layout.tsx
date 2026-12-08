import { LegalNav } from "@/components/legal-nav";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getCompany } from "@/lib/company";

export const dynamic = "force-dynamic";

export default async function LegalLayout({ children }: { children: React.ReactNode }) {
  const c = await getCompany();
  return (
    <>
      <SiteHeader />
      <div className="mx-auto grid w-full max-w-7xl flex-1 gap-4 px-3 py-4 sm:px-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-[100px] lg:self-start">
          <div className="shell-panel p-3">
            <p className="px-3.5 pb-2 pt-2 text-sm font-semibold text-faint">Yasal belgeler</p>
            <LegalNav />
          </div>
          <div className="shell-panel mt-4 hidden p-6 text-sm leading-relaxed text-muted lg:block">
            <p className="font-semibold text-foreground">Hizmet sağlayıcı</p>
            <p className="mt-2">{c.name}</p>
            <p>{c.jurisdiction} sicilinde kayıtlı</p>
            {c.number && <p>Şirket no. {c.number}</p>}
            {c.address && <p className="mt-2 whitespace-pre-line">{c.address}</p>}
            {c.legalEmail && (
              <a href={`mailto:${c.legalEmail}`} className="mt-2 block text-link hover:underline">
                {c.legalEmail}
              </a>
            )}
          </div>
        </aside>
        <main className="shell-panel legal-prose px-6 py-10 sm:px-12 sm:py-14">
          {children}
          <p className="mt-14 border-t border-border pt-6 text-[13px] leading-relaxed text-faint">
            Bu belge {c.name} tarafından yayımlanmıştır. Türkçe metin ile başka bir dildeki metin arasında fark olursa, tüketici olarak
            sahip olduğun zorunlu haklar saklı kalmak kaydıyla Türkçe metin esas alınır.
          </p>
        </main>
      </div>
      <SiteFooter />
    </>
  );
}
