import Link from "next/link";

export function SiteFooter() {
  return (
    <footer>
      <div className="grass" aria-hidden />
      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-12 text-sm text-muted sm:grid-cols-3">
        <div>
          <p className="font-display text-lg text-foreground">Hova Nodes</p>
          <p className="mt-2">Minecraft sunucu, AFK bot, Discord bot ve web hosting.</p>
        </div>
        <div className="flex flex-col gap-2">
          <Link href="/#paketler" className="hover:text-foreground">Minecraft, Bot ve Web Hosting</Link>
          <Link href="/afk" className="hover:text-foreground">AFK Bot</Link>
          <Link href="/pazar" className="hover:text-foreground">Pazar Yeri</Link>
          <Link href="/sunucular" className="hover:text-foreground">Sunucu Listesi</Link>
          <Link href="/#sss" className="hover:text-foreground">Sıkça Sorulan Sorular</Link>
        </div>
        <div className="flex flex-col gap-2">
          <Link href="/gizlilik" className="hover:text-foreground">Gizlilik ve KVKK</Link>
          <Link href="/kullanim-sartlari" className="hover:text-foreground">Kullanım Şartları</Link>
          <Link href="/iade-politikasi" className="hover:text-foreground">İade Politikası</Link>
        </div>
      </div>
      <p className="pb-8 text-center text-xs text-muted">© Hova Nodes. Tüm hakları saklıdır.</p>
    </footer>
  );
}
