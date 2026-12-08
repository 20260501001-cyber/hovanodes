import Image from "next/image";
import Link from "next/link";
import { companyLine, getCompany } from "@/lib/company";

const COLS: [string, [string, string][]][] = [
  ["Hizmetler", [["/#paketler", "Minecraft sunucu"], ["/#paketler", "Discord bot hosting"], ["/#paketler", "Web hosting"], ["/afk", "AFK bot"]]],
  ["Topluluk", [["/sunucular", "Sunucu listesi"], ["/pazar", "Pazar yeri"], ["/#sss", "Sık sorulanlar"], ["/panel/destek", "Destek"]]],
  ["Şirket", [["/kurumsal", "Kurumsal bilgiler"], ["/kullanim-sartlari", "Kullanım şartları"], ["/gizlilik", "Gizlilik politikası"], ["/cerez-politikasi", "Çerez politikası"], ["/iade-politikasi", "İade ve iptal"]]],
];

export async function SiteFooter() {
  const company = await getCompany();
  return (
    <footer className="px-3 pb-3 sm:px-4 sm:pb-4">
      <div className="shell-panel mx-auto max-w-7xl px-6 py-12 sm:px-10">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Link href="/" className="flex items-center gap-2.5">
              <Image src="/logo.png" alt="" width={36} height={36} className="rounded-[10px]" />
              <span className="text-[19px] font-extrabold tracking-tight">HovaNodes</span>
            </Link>
            <p className="mt-4 max-w-xs text-[15px] leading-relaxed text-muted">
              Minecraft sunucuları, Discord botları, web siteleri ve AFK botlar için tek hesap, tek panel.
            </p>
          </div>
          {COLS.map(([title, items]) => (
            <div key={title}>
              <p className="text-sm font-semibold">{title}</p>
              <ul className="mt-4 space-y-2.5">
                {items.map(([href, label]) => (
                  <li key={label}>
                    <Link href={href} className="text-[15px] text-muted transition hover:text-foreground">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6 text-sm text-faint">
          <p>
            © {new Date().getFullYear()} {companyLine(company)}
          </p>
          <p>Ödemeler Polar üzerinden USD olarak alınır. TL fiyatlar bilgi amaçlıdır.</p>
        </div>
      </div>
    </footer>
  );
}
