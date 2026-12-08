import Image from "next/image";
import Link from "next/link";

export const metadata = { title: "Sayfa bulunamadı" };

export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center p-3 sm:p-4">
      <div className="shell-panel flex min-h-[calc(100vh-32px)] w-full flex-col items-center justify-center px-6 py-16 text-center">
        <Link href="/" className="mb-12 flex items-center gap-2.5">
          <Image src="/logo.png" alt="Hova Nodes" width={36} height={36} className="rounded-[10px]" />
          <span className="text-[19px] font-extrabold tracking-tight">HovaNodes</span>
        </Link>
        <p className="text-[15px] font-semibold text-muted">Hata 404</p>
        <h1 className="mt-3 text-[36px] font-bold leading-tight tracking-tight sm:text-[48px]">Bu sayfayı bulamadık.</h1>
        <p className="mt-4 max-w-md text-[17px] leading-relaxed text-muted">
          Link eski olabilir ya da sayfa taşınmış olabilir. Aradığın şey bir hizmet ya da faturaysa panelinden ulaşabilirsin.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/panel" className="btn-mc !py-3">Panelime git</Link>
          <Link href="/" className="btn-mc-ghost !py-3">Ana sayfa</Link>
        </div>
      </div>
    </main>
  );
}
