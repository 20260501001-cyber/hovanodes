import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { getCompany } from "@/lib/company";

export const dynamic = "force-dynamic";

const POINTS = [
  ["Tek hesap, tek panel", "Minecraft sunucun, Discord botun, web siten ve AFK botun aynı yerden yönetilir."],
  ["Ücretsiz başlangıç sunucusu", "E-postanı onayladıktan sonra panelden tek tıkla kalıcı ücretsiz sunucunu açarsın."],
  ["Sözleşmesiz ödeme", "Aylık ya da dönemlik öde, istediğin zaman iptal et. Ödemeler Polar üzerinden güvenle alınır."],
] as const;

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const company = await getCompany();
  return (
    // Geniş ekranda sayfa kaymaz: iki sütun ekran yüksekliğine sabit, uzun form kendi içinde kayar.
    <div className="grid min-h-dvh flex-1 gap-3 p-3 sm:gap-4 sm:p-4 lg:h-dvh lg:max-h-dvh lg:min-h-0 lg:flex-none lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
      {/* Sol: form */}
      <div className="shell-panel flex min-h-0 flex-col px-6 py-6 sm:px-10 sm:py-8 lg:overflow-y-auto">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <Image src="/logo.png" alt="Hova Nodes" width={36} height={36} className="rounded-[10px]" priority />
            <span className="text-[19px] font-extrabold tracking-tight">HovaNodes</span>
          </Link>
          <Link href="/" className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm text-muted transition hover:bg-surface hover:text-foreground">
            <Icon name="arrow" className="h-4 w-4 rotate-180" /> Ana sayfa
          </Link>
        </div>

        {/* Üstten sabit boşlukla hizalanır; hata mesajı çıkınca form yerinden oynamaz. */}
        <main className="mx-auto w-full max-w-[420px] flex-1 pb-12 pt-12 lg:pt-[clamp(2rem,11vh,7rem)]">{children}</main>

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[13px] text-faint">
          <p>© {new Date().getFullYear()} {company.name}</p>
          <nav className="flex gap-4">
            <Link href="/gizlilik" className="hover:text-foreground">Gizlilik</Link>
            <Link href="/kullanim-sartlari" className="hover:text-foreground">Şartlar</Link>
            <Link href="/kurumsal" className="hover:text-foreground">Kurumsal</Link>
          </nav>
        </div>
      </div>

      {/* Sağ: tanıtım (sadece geniş ekranda) */}
      <aside className="relative hidden min-h-0 overflow-hidden rounded-[28px] bg-[#ececec] p-10 text-[#0a0a0a] lg:flex lg:flex-col xl:p-14">
        <div className="dot-map-corner pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative max-w-md">
          <h2 className="text-[34px] font-bold leading-[1.1] tracking-tight xl:text-[40px]">Sunucuların seni bekliyor.</h2>
          <p className="mt-4 text-[16px] leading-relaxed text-black/60">
            Hova Nodes hesabınla siparişlerini, faturalarını ve destek taleplerini tek ekrandan takip edersin.
          </p>
        </div>

        {/* Panel önizlemesi */}
        <div className="relative mt-10 max-w-md rounded-[22px] bg-[#0c0c0d] p-3 text-foreground shadow-[0_30px_60px_-30px_rgba(0,0,0,.5)]">
          <div className="flex items-center justify-between px-2 pb-3 pt-1">
            <p className="text-sm font-semibold">Hizmetlerim</p>
            <span className="text-xs text-faint">3 aktif</span>
          </div>
          {[
            ["thumb-grass", "Survival SMP", "Minecraft · 6 GB", "Çalışıyor"],
            ["thumb-bot", "Moderasyon botu", "Discord bot · 512 MB", "Çalışıyor"],
            ["thumb-web", "klan-sitesi.com", "Web hosting · 10 GB", "Aktif"],
          ].map(([thumb, name, meta, status]) => (
            <div key={name} className="row-item mb-1.5 last:mb-0">
              <span className={thumb + " h-10 w-10 shrink-0 rounded-xl"} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14.5px] font-semibold">{name}</p>
                <p className="truncate text-xs text-muted">{meta}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-accent">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" /> {status}
              </span>
            </div>
          ))}
        </div>

        <ul className="relative mt-auto grid gap-5 pt-12 [@media(max-height:820px)]:hidden">
          {POINTS.map(([t, d]) => (
            <li key={t} className="flex gap-3.5">
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#0a0a0a] text-white">
                <Icon name="check" className="h-3.5 w-3.5" />
              </span>
              <div>
                <p className="text-[15px] font-semibold">{t}</p>
                <p className="mt-0.5 text-[14px] leading-relaxed text-black/55">{d}</p>
              </div>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
