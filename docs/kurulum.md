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

## Yedekleme

Veritabanını her gün yedekle:

```bash
docker compose exec -T postgres pg_dump -U hova hova | gzip > /root/yedek/hova-$(date +%F).sql.gz
```
