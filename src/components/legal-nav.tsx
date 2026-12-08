"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

export const LEGAL_PAGES: [string, string, IconName][] = [
  ["/kurumsal", "Kurumsal bilgiler", "building"],
  ["/kullanim-sartlari", "Kullanım şartları", "scale"],
  ["/gizlilik", "Gizlilik politikası", "shield"],
  ["/cerez-politikasi", "Çerez politikası", "file"],
  ["/iade-politikasi", "İade ve iptal", "receipt"],
];

export function LegalNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col">
      {LEGAL_PAGES.map(([href, label, icon]) => {
        const on = path === href;
        return (
          <Link
            key={href}
            href={href}
            className={
              "flex shrink-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] transition " +
              (on ? "bg-surface-2 font-semibold text-foreground" : "text-muted hover:bg-surface hover:text-foreground")
            }
          >
            <Icon name={icon} className="h-[18px] w-[18px]" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
