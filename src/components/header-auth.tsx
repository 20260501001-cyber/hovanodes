"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Me = { name: string; admin: boolean } | null;

/** Üst menüdeki giriş düğmeleri: oturum açıksa "Panelim" gösterir. */
export function HeaderAuth({ mobile = false }: { mobile?: boolean }) {
  const [me, setMe] = useState<Me | undefined>(undefined);
  useEffect(() => {
    let live = true;
    fetch("/api/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Me) => live && setMe(d))
      .catch(() => live && setMe(null));
    return () => {
      live = false;
    };
  }, []);

  if (mobile) {
    return me ? (
      <Link href={me.admin ? "/admin" : "/panel"} className="block rounded-xl px-3 py-2.5 text-[15px] hover:bg-white/5">
        {me.admin ? "Yönetim paneli" : "Panelim"}
      </Link>
    ) : (
      <Link href="/giris" className="block rounded-xl px-3 py-2.5 text-[15px] hover:bg-white/5">Giriş yap</Link>
    );
  }
  if (me) {
    const initials = me.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
    return (
      <Link href="/panel" className="btn-mc-ghost !gap-2.5 !py-2 !pl-2">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent text-[12px] font-bold text-accent-ink">{initials}</span>
        Panelim
      </Link>
    );
  }
  return (
    <>
      <Link href="/giris" className="hidden rounded-xl px-3.5 py-2 text-[15px] font-medium text-muted hover:text-foreground sm:block">
        Giriş yap
      </Link>
      <Link href="/kayit" className="btn-mc !py-2.5">
        Hesap aç
      </Link>
    </>
  );
}
