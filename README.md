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
npm run dev                   # http://localhost:3000
npm run worker                # ayrı terminalde
```

Şema değişince: `npm run db:generate` ile yeni migration üret.

## Klasörler

| Yol | İçerik |
| --- | --- |
| `src/app` | Sayfalar (ana sayfa, panel, admin) |
| `src/db/schema.ts` | Veritabanı şeması |
| `src/lib` | Ortam değişkenleri, şifreleme, yardımcılar |
| `src/worker` | Kurulum, askıya alma, silme, hareketsizlik işleri |
| `drizzle/` | SQL migration dosyaları |
| `docs/kurulum.md` | Sunucuya kurulum rehberi |

## Yol haritası

0. Altyapı (bu sürüm)
1. Ana sayfa ve tasarım
2. Hesap, 2FA, roller, admin bağlantı ayarları
3. Ürünler ve Polar ödeme
4. Pterodactyl / Plesk otomatik kurulum ve askıya alma
5. Site içi müşteri paneli (konsol, dosyalar)
6. Ücretsiz sunucu ve kötüye kullanım önlemleri
7. Ticket + Discord
8. Yayın
