#!/usr/bin/env bash
# HovaAFK kurulum / güncelleme betiği — Ubuntu 22.04
# Kullanım:  sudo bash deploy/install.sh
# Tekrar çalıştırılabilir: yarım kalan adımları tamamlar, kodu günceller; .env ve data/ korunur.
set -euo pipefail

APP_DIR=/opt/hovaafk
APP_USER=hovaafk
SRC_DIR="$(cd "$(dirname "$0")/.." && pwd)"
NGINX_SITE=/etc/nginx/sites-available/hovaafk

if [ "$(id -u)" -ne 0 ]; then echo "Root ile çalıştır: sudo bash deploy/install.sh"; exit 1; fi

# ---------- Dosya bütünlüğü (zip yarım/eski açıldıysa kurulumu durdur) ----------
if [ -f "$SRC_DIR/deploy/MANIFEST.sha256" ]; then
  echo "==> Dosya bütünlüğü kontrolü"
  if ! BAD="$(cd "$SRC_DIR" && sha256sum -c --quiet deploy/MANIFEST.sha256 2>&1)"; then
    echo "!! Bazı dosyalar eksik ya da eski sürümden kalmış:"
    echo "$BAD" | grep -v '^sha256sum: WARNING' | head -20
    echo
    echo "Zip'i üzerine yazarak (-o) tekrar aç ve kurulumu yeniden çalıştır:"
    echo "  cd ~ && unzip -o hovaafk.zip && cd hovaafk && sudo bash deploy/install.sh"
    exit 1
  fi
  echo "   $(wc -l < "$SRC_DIR/deploy/MANIFEST.sha256") dosya güncel (HovaAFK $(grep -m1 '"version"' "$SRC_DIR/package.json" | cut -d'"' -f4))"
fi

# ---------- Domain / e-posta ----------
DOMAIN="${DOMAIN:-}"
EMAIL="${EMAIL:-}"
if [ -z "$DOMAIN" ] && [ -f "$APP_DIR/.env" ]; then
  DOMAIN="$(grep -E '^BASE_URL=' "$APP_DIR/.env" | cut -d= -f2- | sed -E 's#^https?://##; s#/.*$##')"
  case "$DOMAIN" in ""|*ornekdomain*|localhost*) DOMAIN="" ;; esac
fi
[ -n "$DOMAIN" ] || read -rp "Domain (örn. afk.ornek.com): " DOMAIN
DOMAIN="${DOMAIN#http://}"; DOMAIN="${DOMAIN#https://}"; DOMAIN="${DOMAIN%%/*}"
NEED_SSL=0
if [ ! -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]; then
  NEED_SSL=1
  [ -n "$EMAIL" ] || read -rp "SSL sertifikası için e-posta: " EMAIL
fi

echo "==> Paketler kuruluyor"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl ca-certificates gnupg rsync nginx certbot python3-certbot-nginx build-essential

has_node() {
  command -v node >/dev/null 2>&1 && \
  node --disable-warning=ExperimentalWarning -e "require('node:sqlite'); process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" 2>/dev/null
}
if ! has_node; then
  echo "==> Node.js 22 kuruluyor"
  curl -4 -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
has_node || { echo "Node.js 22.13+ gerekli (node:sqlite)."; exit 1; }

echo "==> Kullanıcı ve dosyalar"
id -u "$APP_USER" >/dev/null 2>&1 || useradd --system --home-dir "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
mkdir -p "$APP_DIR"
rsync -a --delete --exclude node_modules --exclude data --exclude .env --exclude .git --exclude .npm "$SRC_DIR"/ "$APP_DIR"/
mkdir -p "$APP_DIR/data"
if [ ! -f "$APP_DIR/.env" ]; then
  cp "$APP_DIR/.env.example" "$APP_DIR/.env"
  chmod 600 "$APP_DIR/.env"
fi
sed -i "s#^BASE_URL=.*#BASE_URL=https://$DOMAIN#" "$APP_DIR/.env"
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

echo "==> npm bağımlılıkları"
cd "$APP_DIR"
npm_install() {
  sudo -u "$APP_USER" env HOME="$APP_DIR" NODE_OPTIONS="--dns-result-order=ipv4first" \
    npm install --omit=dev --no-audit --no-fund --loglevel=http --fetch-timeout=30000 --fetch-retries=2 "$@"
}
# IPv6'sı çalışmayan sunucularda IPv4'ü öncelikli yap (npm/Node takılmasını önler)
if ! curl -6 -s -o /dev/null --max-time 5 https://registry.npmjs.org/ 2>/dev/null; then
  grep -q '^precedence ::ffff:0:0/96' /etc/gai.conf 2>/dev/null || echo 'precedence ::ffff:0:0/96  100' >> /etc/gai.conf
fi
REGISTRY_ARGS=()
if ! curl -4 -s -o /dev/null --max-time 10 https://registry.npmjs.org/; then
  echo "!! registry.npmjs.org'a ulaşılamıyor, doğrudan yedek registry (npmmirror) kullanılacak."
  REGISTRY_ARGS=(--registry=https://registry.npmmirror.com)
fi
if ! npm_install "${REGISTRY_ARGS[@]}"; then
  echo "!! npm kurulumu başarısız, yedek registry (npmmirror) ile tekrar deneniyor…"
  npm_install --registry=https://registry.npmmirror.com || {
    echo
    echo "npm paketleri indirilemedi. Sunucunun internet çıkışını kontrol et:"
    echo "  curl -4 -I https://registry.npmmirror.com/mineflayer"
    echo "  curl -I https://www.google.com"
    exit 1
  }
fi
echo "==> Paket kontrolü"
sudo -u "$APP_USER" node --disable-warning=ExperimentalWarning -e "require('mineflayer'); require('mineflayer-pathfinder'); require('prismarine-viewer/viewer/lib/worldView'); require('prismarine-viewer/lib/common'); require('express'); require('socket.io'); console.log('   mineflayer + yol bulma + canlı görüntü paketleri tamam')" \
  || echo "!! Canlı görüntü paketleri yüklenemedi; yukarıdaki hatayı kontrol et."
echo "==> Eşya dokuları"
sudo -u "$APP_USER" node --disable-warning=ExperimentalWarning -e "const m = require('$APP_DIR/src/lib/mcAssets'); console.log('   ' + (typeof m.describe === 'function' ? m.describe() : 'src/lib/mcAssets.js eski sürüm, zip tam açılmamış'))" \
  || echo "!! Doku kontrolü çalışmadı (site yine de açılır)."

echo "==> systemd servisi"
cp "$APP_DIR/deploy/hovaafk.service" /etc/systemd/system/hovaafk.service
systemctl daemon-reload
systemctl enable hovaafk >/dev/null

if [ ! -f "$NGINX_SITE" ]; then
  echo "==> nginx"
  sed "s/__DOMAIN__/$DOMAIN/g" "$APP_DIR/deploy/nginx.conf" > "$NGINX_SITE"
  ln -sf "$NGINX_SITE" /etc/nginx/sites-enabled/hovaafk
  rm -f /etc/nginx/sites-enabled/default
  nginx -t
  systemctl reload nginx
  if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
    ufw allow 'Nginx Full' || true
  fi
fi

# Eski kurulumlarda canlı görüntü (/viewer/) WebSocket bloğunu ekle
if [ -f "$NGINX_SITE" ] && ! grep -q "location ^~ /viewer/" "$NGINX_SITE"; then
  echo "==> nginx: canlı görüntü bloğu ekleniyor"
  cp "$NGINX_SITE" "$NGINX_SITE.bak"
  python3 - "$NGINX_SITE" "$APP_DIR/deploy/nginx-viewer.snippet" <<'PY'
import sys
site, snip = sys.argv[1], open(sys.argv[2]).read()
s = open(site).read()
s = s.replace("    location / {", snip + "    location / {")
open(site, "w").write(s)
PY
  if nginx -t; then systemctl reload nginx; else echo "!! nginx testi başarısız, eski dosya geri yükleniyor"; cp "$NGINX_SITE.bak" "$NGINX_SITE"; fi
fi

if [ "$NEED_SSL" = 1 ]; then
  echo "==> SSL (Let's Encrypt)"
  certbot --nginx -d "$DOMAIN" -m "$EMAIL" --agree-tos --redirect -n || \
    echo "!! SSL alınamadı. Domain'in A kaydı bu sunucuyu gösteriyor mu? Sonra tekrar: sudo bash deploy/install.sh"
fi

systemctl restart hovaafk
sleep 2
systemctl --no-pager --lines=5 status hovaafk || true

echo
echo "Kurulum tamam: https://$DOMAIN  (HovaAFK $(node -p "require('$APP_DIR/package.json').version"))"
echo "  Ayarlar:        sudo nano $APP_DIR/.env   (ADMIN_EMAILS, Paddle, Shopier)"
echo "  Yeniden başlat: sudo systemctl restart hovaafk"
echo "  Loglar:         journalctl -u hovaafk -f"
