import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "https://hovanodes.com"),
  title: {
    default: "Hova Nodes | Minecraft Sunucu Kiralama ve Web Hosting",
    template: "%s | Hova Nodes",
  },
  description:
    "Türkiye lokasyonlu, düşük pingli Minecraft sunucu kiralama ve web hosting. Yeni üyelere ücretsiz Minecraft sunucusu.",
  openGraph: { type: "website", locale: "tr_TR", siteName: "Hova Nodes" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
