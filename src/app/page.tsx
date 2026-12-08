// Geçici açılış sayfası. Asıl tasarım Aşama 1'de yapılacak.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <span className="rounded-full border border-border bg-surface px-4 py-1 text-sm text-muted">
        Çok yakında
      </span>
      <h1 className="text-5xl font-bold tracking-tight sm:text-6xl">
        Hova <span className="text-accent">Nodes</span>
      </h1>
      <p className="max-w-xl text-lg text-muted">
        Türkiye lokasyonlu Minecraft sunucu kiralama ve web hosting. Yeni üyelere ücretsiz Minecraft sunucusu.
      </p>
    </main>
  );
}
