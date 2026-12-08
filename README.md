# Hova Nodes

Minecraft ağırlıklı hosting satış sitesi ve billing paneli. Pterodactyl (oyun sunucusu) ve Plesk (web hosting) otomasyonu, Polar ile ödeme.

## Yığın

- Next.js (App Router) + TypeScript + Tailwind
- PostgreSQL + Drizzle ORM
- Redis + BullMQ (arka plan işleri)
- Docker Compose + Nginx (Ubuntu 24.04)

## Geliştirme

```bash
cp .env.example .env          # değerleri doldur
docker compose up -d postgres redis
npm install
npm run db:migrate
npm run db:seed               # örnek paketler
npm run admin:create -- sen@mail.com Sifre1234
npm run dev                   # http://localhost:3000
npm run worker                # ayrı terminalde
```

Şema değişince: `npm run db:generate` ile yeni migration üret. Testler: `npm test`.

## Nasıl çalışır

- **Sipariş:** Müşteri paket ve dönem seçer → fatura + bekleyen hizmet oluşur → Polar ödeme sayfası → `order.paid` webhook'u → worker hizmeti uygun node'a kurar.
- **Yenileme:** Polar aboneliği her dönem `order.paid` gönderir, vade uzar. Ödeme gelmezse saatlik tarama hatırlatır, askıya alır (Pterodactyl/Plesk'te de) ve süre sonunda siler. Süreler adminden ayarlanır.
- **Ücretsiz sunucu:** E-posta onayı, geçici e-posta engeli, Gmail takma ad tespiti, IP limiti ve cihaz parmak izi. Aynı cihazdan ikinci talep admin onayına düşer. Panel aktivitesi olmazsa sunucu kapanır, belirlenen gün sonra uyarı e-postası ve silme.
- **Site içi panel:** Canlı konsol (Wings websocket), güç düğmeleri, dosya yöneticisi, dosya yükleme, yedekler. Web hosting müşterileri Plesk bilgilerini panelde görür.
- **Discord bot hosting:** Node.js/Python egg'leriyle Pterodactyl üzerinden, aynı site içi panel.
- **Mod/eklenti:** Modrinth arama, Paper/Fabric/Forge/NeoForge için tek tık kurulum.
- **Subdomain:** Sipariş ve sonrasında `isim.alanadi` seçimi, Cloudflare A/SRV kaydı otomatik.
- **Vitrin:** Müşteriler sunucusunu listeler, canlı oyuncu sayısı ve günlük oy.
- **Premium deneme ve uyku:** Saatlik deneme sunucusu; ücretsiz sunucular oyuncu yokken uyur.
- **Pazar yeri:** Kullanıcılar harita/ayar/skript satar, bakiye ile alım, komisyon, para çekme talebi, admin onayı.
- **Hova AFK:** `afk/` klasöründeki bot motoru, Hova hesabıyla tek giriş; planlar Polar ile satılır.
- **Admin:** Hizmetler, kullanıcılar (rol, yasak, çoklu hesap onayı), faturalar, kuponlar, destek, ürünler, bağlantılar/node'lar, ayarlar, roller, duyurular, işlem kayıtları.

## Klasörler

| Yol | İçerik |
| --- | --- |
| `src/app` | Sayfalar (ana sayfa, panel, admin) |
| `src/db/schema.ts` | Veritabanı şeması |
| `src/lib` | Ortam değişkenleri, şifreleme, yardımcılar |
| `src/worker` | Kurulum, askıya alma, silme, hareketsizlik işleri |
| `afk/` | Hova AFK bot servisi (Node.js, SQLite) |
| `drizzle/` | SQL migration dosyaları |
| `docs/kurulum.md` | Sunucuya kurulum rehberi |

## Yol haritası

Aşama 0–8 tamamlandı. v2: tema, AFK, pazar yeri, Discord bot, subdomain, vitrin, deneme, uyku. Sonraki: VDS (Proxmox), referans sistemi, hizmetleri bakiye ile ödeme, Discord ile giriş, İngilizce arayüz.
