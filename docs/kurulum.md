# Kurulum (Ubuntu 24.04)

## 1. Docker

```bash
sudo apt update && sudo apt install -y ca-certificates curl git nginx
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER   # sonra oturumu kapatıp aç
```

## 2. Kod ve ayarlar

```bash
git clone https://github.com/20260501001-cyber/hovanodes.git
cd hovanodes
cp .env.example .env
openssl rand -base64 32   # SETTINGS_ENCRYPTION_KEY
openssl rand -base64 48   # AUTH_SECRET
nano .env                 # APP_URL, POSTGRES_PASSWORD (DATABASE_URL içinde de), anahtarlar
docker compose up -d --build
```

Uygulama sadece `127.0.0.1:3000` üzerinde dinler, dışarıya Nginx açar.

İlk yönetici hesabını ve örnek paketleri oluştur:

```bash
docker compose run --rm migrate npm run admin:create -- sen@mail.com GucluSifre123
docker compose run --rm migrate npm run db:seed   # isteğe bağlı örnek paketler
```

Sonra `https://hovanodes.com/giris` ile giriş yap, admin paneli açılır.

## 3. Nginx + SSL

`/etc/nginx/sites-available/hovanodes`:

```nginx
server {
    server_name hovanodes.com www.hovanodes.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/hovanodes /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d hovanodes.com -d www.hovanodes.com
```

Cloudflare kullanılacaksa DNS kaydını proxy (turuncu bulut) açık yap ve SSL modunu "Full (strict)" seç.

## 4. Güncelleme

```bash
git pull && docker compose up -d --build
```

## 5. Pterodactyl Wings (site içi konsol için, Aşama 5)

Her node'daki `/etc/pterodactyl/config.yml` içinde:

```yaml
allowed_origins:
  - https://hovanodes.com
```

Sonra `systemctl restart wings`.

## 6. Admin panelinden bağlantılar

**Ayarlar** sayfasında:
- **Polar:** Polar panelinde Settings > Developers'tan bir Organization Access Token oluştur ve gir. Test bitene kadar sandbox modunu `true` bırak.
- **Polar webhook:** Polar'da webhook ekle: `https://hovanodes.com/api/webhooks/polar`, olaylar: `order.paid`, `subscription.*`. Verilen secret'ı ayarlara gir.
- **Resend:** API anahtarı ve doğrulanmış alan adından gönderen adres (örn. `Hova Nodes <noreply@hovanodes.com>`).
- **Discord:** Bildirim kanalının webhook URL'si ve davet linki.
- **Turnstile (önerilir):** Cloudflare > Turnstile'dan site ve secret key.

**Bağlantılar ve node'lar** sayfasında:
- **Pterodactyl:** Panel URL, Application API anahtarı (`ptla_`, tüm okuma/yazma izinleri) ve root admin hesabından Client API anahtarı (`ptlc_`). "Bağlantıyı test et" node ID'lerini gösterir.
- **Plesk:** Panel URL (`https://sunucu:8443`) ve `plesk bin secret_key -c -ip-address <site sunucusu IP>` ile oluşturulan anahtar. Test, servis planlarını listeler.
- **Node:** Her Pterodactyl node'u için Pterodactyl ID, satılabilir RAM/disk (MB). Ücretsiz sunucular ayrı node'a gitsin istersen "Ücretsiz sunucular bu node'a" işaretle. Plesk sunucusu için de bir node ekle (ID boş).

**Ürünler** sayfasında her paket için:
- Özellikler JSON: Minecraft için `nestId`, `eggId` (Pterodactyl'deki Paper/Forge egg'i), `memory`, `disk` (MB), `cpu` (%). Web için Plesk `servicePlan` adı.
- Polar'da her paket ve dönem için **abonelik ürünü** oluştur, ürün ID'lerini `{"monthly": "..."}` şeklinde gir.

## Yedekleme

Veritabanını her gün yedekle:

```bash
docker compose exec -T postgres pg_dump -U hova hova | gzip > /root/yedek/hova-$(date +%F).sql.gz
```
