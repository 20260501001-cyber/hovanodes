#!/usr/bin/env bash
# Hova Nodes otomatik kurulum (Ubuntu 24.04)
# Kullanım:  sudo bash install.sh
# Tekrar çalıştırılabilir: mevcut .env dosyalarına dokunmaz, sadece günceller ve yeniden başlatır.
set -euo pipefail

G='\033[1;32m'; Y='\033[1;33m'; R='\033[1;31m'; N='\033[0m'
say()  { echo -e "${G}==>${N} $*"; }
warn() { echo -e "${Y}!!${N} $*"; }
die()  { echo -e "${R}HATA:${N} $*"; exit 1; }

[ "$(id -u)" -eq 0 ] || die "root olarak çalıştır: sudo bash install.sh"
. /etc/os-release
[ "${ID:-}" = "ubuntu" ] || die "Bu betik Ubuntu içindir."
[ "${VERSION_ID:-}" = "24.04" ] || warn "Ubuntu 24.04 için yazıldı, sende ${VERSION_ID:-?} var. Devam ediliyor."

REPO="https://github.com/20260501001-cyber/hovanodes.git"
SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Betik zaten indirilmiş reponun içinden çalışıyorsa orayı kullan
if [ -z "${HOVA_DIR:-}" ] && [ -f "$SELF_DIR/docker-compose.yml" ] && [ -d "$SELF_DIR/.git" ]; then DIR="$SELF_DIR"; else DIR="${HOVA_DIR:-/opt/hovanodes}"; fi

# ---------- Sorular ----------
ask() { local v; read -rp "$1 " v; echo "${v:-$2}"; }
DOMAIN="${DOMAIN:-$(ask 'Alan adı (örn. hovanodes.com):' '')}"
[ -n "$DOMAIN" ] || die "Alan adı gerekli."
DOMAIN="${DOMAIN#http*://}"; DOMAIN="${DOMAIN%/}"
EMAIL="${EMAIL:-$(ask 'SSL ve yönetici e-postası:' '')}"
[[ "$EMAIL" == *@* ]] || die "Geçerli bir e-posta gir."
AFK_HOST="${AFK_HOST:-$(ask "AFK alt alan adı [afk.$DOMAIN]:" "afk.$DOMAIN")}"
WWW="${WWW:-$(ask "www.$DOMAIN da açılsın mı? [E/h]:" "E")}"

# ---------- Paketler ----------
say "Sistem güncelleniyor ve paketler kuruluyor"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl git nginx certbot python3-certbot-nginx ufw openssl dnsutils

if ! command -v docker >/dev/null 2>&1; then
  say "Docker kuruluyor"
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker nginx

# ---------- Güvenlik duvarı ----------
say "Güvenlik duvarı (22, 80, 443)"
ufw allow OpenSSH >/dev/null
ufw allow 'Nginx Full' >/dev/null
ufw --force enable >/dev/null

# ---------- Kod ----------
if [ -d "$DIR/.git" ]; then
  say "Kod güncelleniyor ($DIR)"
  git config --global --add safe.directory "$DIR"
  git -C "$DIR" pull --ff-only || warn "git pull yapılamadı, mevcut kodla devam ediliyor."
else
  say "Kod indiriliyor ($DIR)"
  git clone "$REPO" "$DIR"
fi
cd "$DIR"

# ---------- Ortam dosyaları ----------
FIRST_RUN=0
if [ ! -f .env ]; then
  FIRST_RUN=1
  say ".env oluşturuluyor (rastgele anahtarlarla)"
  PGPASS="$(openssl rand -hex 24)"
  cat > .env <<ENV
APP_URL=https://$DOMAIN
POSTGRES_PASSWORD=$PGPASS
DATABASE_URL=postgres://hova:$PGPASS@postgres:5432/hova
REDIS_URL=redis://redis:6379
SETTINGS_ENCRYPTION_KEY=$(openssl rand -base64 32)
AUTH_SECRET=$(openssl rand -base64 48)
COOKIE_DOMAIN=.$DOMAIN
UPLOAD_DIR=/app/data/uploads
ENV
  chmod 600 .env
fi

if [ ! -f afk/.env ]; then
  say "afk/.env oluşturuluyor"
  cat > afk/.env <<ENV
BASE_URL=https://$AFK_HOST
PORT=3100
HOST=0.0.0.0
DATA_DIR=/data
BRAND_NAME=Hova AFK
HOVA_INTERNAL_URL=http://web:3000
HOVA_PUBLIC_URL=https://$DOMAIN
HOVA_SHARED_SECRET=$(openssl rand -hex 32)
HOVA_COOKIE=hova_session
MAX_BOTS_GLOBAL=150
FREE_SESSION_HOURS=12
TIMEZONE=Europe/Istanbul
ENV
  chmod 600 afk/.env
fi
AFK_SECRET="$(grep '^HOVA_SHARED_SECRET=' afk/.env | cut -d= -f2-)"

# ---------- Docker ----------
say "Uygulama derleniyor ve başlatılıyor (ilk seferde birkaç dakika sürer)"
docker compose up -d --build
docker compose run --rm migrate npx tsx scripts/set-settings.ts \
  "afk.internalUrl=http://afk:3100" "afk.publicUrl=https://$AFK_HOST" "afk.sharedSecret=$AFK_SECRET" >/dev/null

if [ "$FIRST_RUN" = 1 ]; then
  say "Yönetici hesabı ve örnek paketler"
  ADMIN_PASS="$(openssl rand -base64 12 | tr -d '/+=')"
  docker compose run --rm migrate npm run -s admin:create -- "$EMAIL" "$ADMIN_PASS"
  docker compose run --rm migrate npm run -s db:seed || true
fi

# ---------- Nginx ----------
say "Nginx yapılandırılıyor"
NAMES="$DOMAIN"; [[ "$WWW" =~ ^[EeYy] ]] && NAMES="$DOMAIN www.$DOMAIN"
PROXY='proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;'
cat > /etc/nginx/sites-available/hovanodes <<NGX
server {
    listen 80;
    listen [::]:80;
    server_name $NAMES;
    client_max_body_size 110m;   # pazar yeri dosya yükleme

    location / {
        proxy_pass http://127.0.0.1:3000;
        $PROXY
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 120s;
    }
}

server {
    listen 80;
    listen [::]:80;
    server_name $AFK_HOST;
    client_max_body_size 2m;

    location ~ ^/api/(events|bots/\d+/events)\$ {
        proxy_pass http://127.0.0.1:3100;
        $PROXY
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 1h;
    }

    location ^~ /viewer/ {
        proxy_pass http://127.0.0.1:3100;
        $PROXY
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_buffering off;
        proxy_read_timeout 1h;
    }

    location / {
        proxy_pass http://127.0.0.1:3100;
        $PROXY
    }
}
NGX
ln -sf /etc/nginx/sites-available/hovanodes /etc/nginx/sites-enabled/hovanodes
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

# ---------- SSL ----------
say "SSL sertifikası (Let's Encrypt)"
MYIP="$(curl -fsS4 https://api.ipify.org || true)"
CERT_ARGS=()
for h in $NAMES $AFK_HOST; do
  ip="$(dig +short A "$h" | tail -n1)"
  if [ -n "$ip" ]; then CERT_ARGS+=(-d "$h"); [ "$ip" != "$MYIP" ] && warn "$h -> $ip (bu sunucu $MYIP). Cloudflare proxy açıksa sorun değil."
  else warn "$h için DNS kaydı yok, SSL'e eklenmedi. A kaydını $MYIP adresine yönlendir ve betiği tekrar çalıştır."; fi
done
if [ ${#CERT_ARGS[@]} -gt 0 ]; then
  certbot --nginx --non-interactive --agree-tos --redirect -m "$EMAIL" --expand "${CERT_ARGS[@]}" \
    || warn "SSL alınamadı. DNS'i kontrol edip 'sudo bash install.sh' ile tekrar dene."
fi
systemctl enable --now certbot.timer >/dev/null 2>&1 || true

# ---------- Günlük yedek ----------
say "Günlük veritabanı yedeği (03:30, /var/backups/hovanodes, 14 gün)"
mkdir -p /var/backups/hovanodes
cat > /etc/cron.d/hovanodes-backup <<CRON
30 3 * * * root cd $DIR && docker compose exec -T postgres pg_dump -U hova hova | gzip > /var/backups/hovanodes/hova-\$(date +\%F).sql.gz && find /var/backups/hovanodes -name '*.sql.gz' -mtime +14 -delete
CRON

# ---------- Özet ----------
echo
say "Kurulum tamam!"
echo "  Site:        https://$DOMAIN"
echo "  AFK paneli:  https://$AFK_HOST"
echo "  Admin:       https://$DOMAIN/admin"
if [ "$FIRST_RUN" = 1 ]; then
  echo "  Giriş:       $EMAIL"
  echo "  Şifre:       $ADMIN_PASS   (ilk girişte Hesap sayfasından değiştir, 2FA aç)"
fi
echo
echo "Sıradaki adımlar (hepsi admin panelinden):"
echo "  1) Bağlantılar ve node'lar: Pterodactyl ve Plesk"
echo "  2) Ayarlar: Polar, Resend, Cloudflare, Turnstile, Discord"
echo "  3) Ürünler: Polar ürün ID'leri ve egg ID'leri"
echo "Güncellemek için: sudo bash $DIR/install.sh"
