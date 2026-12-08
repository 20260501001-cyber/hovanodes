import type { Metadata } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { CurrencyProvider } from "@/components/currency";
import { getTryRate } from "@/lib/currency";
import "./globals.css";

// Tek, sade yazı ailesi: başlık ve metin aynı aile, ağırlıkla ayrışır.
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700", "800"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "https://hovanodes.com"),
  title: {
    default: "Hova Nodes | Minecraft Sunucu Kiralama ve Web Hosting",
    template: "%s | Hova Nodes",
  },
  description:
    "Türkiye lokasyonlu Minecraft sunucu kiralama, 7/24 AFK bot, Discord bot ve web hosting. Yeni üyelere kalıcı ücretsiz Minecraft sunucusu.",
  openGraph: { type: "website", locale: "tr_TR", siteName: "Hova Nodes" },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const rate = await getTryRate().catch(() => 34);
  return (
    <html lang="tr" className={`${jakarta.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <CurrencyProvider rate={rate}>{children}</CurrencyProvider>
      </body>
    </html>
  );
}
