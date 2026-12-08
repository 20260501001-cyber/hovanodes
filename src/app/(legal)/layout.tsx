import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16 text-sm leading-7 text-muted [&_h1]:mb-6 [&_h1]:text-3xl [&_h1]:font-bold [&_h1]:text-foreground [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-foreground [&_li]:ml-5 [&_li]:list-disc">
        {children}
        <p className="mt-12 text-xs">
          Bu metin taslaktır ve yayına alınmadan önce bir hukukçu tarafından gözden geçirilmelidir. Son güncelleme: Aralık 2026.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
