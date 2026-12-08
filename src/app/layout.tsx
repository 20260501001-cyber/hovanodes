import type { Metadata } from "next";
import { Geist_Mono, Pixelify_Sans, Rubik } from "next/font/google";
import { CurrencyProvider } from "@/components/currency";
import { getTryRate } from "@/lib/currency";
import "./globals.css";

const rubik = Rubik({ variable: "--font-rubik", subsets: ["latin", "latin-ext"] });
const pixel = Pixelify_Sans({ variable: "--font-pixel", subsets: ["latin", "latin-ext"] });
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
    <html lang="tr" className={`${rubik.variable} ${pixel.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <CurrencyProvider rate={rate}>{children}</CurrencyProvider>
      </body>
    </html>
  );
}
