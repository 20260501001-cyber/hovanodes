# Kurulum (Ubuntu 24.04)

## Hızlı kurulum (tek komut)

Önce DNS'te alan adını, `www` ve `afk` alt alan adlarını sunucunun IP'sine yönlendir (A kaydı). Sonra:

```bash
sudo git clone https://github.com/20260501001-cyber/hovanodes.git /opt/hovanodes
sudo bash /opt/hovanodes/install.sh
```

Repo gizli olduğu için `git clone` GitHub kullanıcı adını ve şifre yerine bir token ister (GitHub > Settings > Developer settings > Fine-grained token, sadece bu repo için "Contents: Read").

Betik alan adını ve e-postanı sorar, gerisini kendisi yapar: Docker, Nginx, güvenlik duvarı, rastgele anahtarlarla `.env`, AFK servisi ve tek giriş ayarı, veritabanı, yönetici hesabı, örnek paketler, Let's Encrypt SSL (otomatik yenileme) ve günlük yedek. Sonunda yönetici şifresini ekrana yazar. Güncellemek için aynı komutu tekrar çalıştır, `.env` dosyalarına dokunmaz.

Aşağıdaki adımlar elle kurulum içindir.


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
- **Plesk:** Sunucu adresi olarak IP ya da alan adı yazman yeterli (port yazmazsan 8443). Giriş yöntemi iki türlü:
  - **Kullanıcı adı ve şifre:** Plesk yönetici hesabı (genelde `admin`).
  - **Secret key:** Plesk sunucusunda `plesk bin secret_key -c -ip-address <bu sitenin sunucu IP'si> -description hova`. Anahtar o IP'ye bağlıdır.
  - Plesk kendi imzalı sertifika kullanıyorsa "SSL sertifikasını doğrula" kapalı kalsın. Panelde Let's Encrypt varsa açabilirsin.
  - Kaydedince bağlantı hemen denenir: sunucu adı, Plesk sürümü, IP ve hizmet planları gösterilir. Plesk bağlantısı için node otomatik açılır.
  - Plesk'te REST API açık olmalı (Plesk 17.8+, varsayılan açık) ve sitenin sunucusundan 8443 portuna erişim olmalı.
- **Node:** Her Pterodactyl node'u için Pterodactyl ID, satılabilir RAM/disk (MB). Ücretsiz sunucular ayrı node'a gitsin istersen "Ücretsiz sunucular bu node'a" işaretle.

**Sunucu yazılımları** sayfasında:
- "Pterodactyl'den ekle" bölümü paneldeki tüm nest ve egg'leri listeler; Paper, Spigot, Vanilla, Fabric, Forge, Bedrock vb. hangisini satacaksan "Ekle"ye bas. Nest ve egg ID'si otomatik gelir.
- Pterodactyl 1.x ve 2.x otomatik algılanır. 2.x'te nest yerine etiketler (tags) kullanılır; listede egg'ler etiketlere göre gruplanır ve Nest ID gerekmez. Application API anahtarına egg (ve varsa tag) okuma izni ver.
- İstersen "Elle ekle" ile egg ID (1.x'te nest ID de) girersin. Docker image, başlangıç komutu ve değişkenler (`MINECRAFT_VERSION=latest` gibi) boş bırakılırsa egg varsayılanı kullanılır. Kaydederken egg'in panelde var olduğu ve değişkenlerin egg'e ait olduğu kontrol edilir.
- Müşteri sipariş, ücretsiz sunucu ve deneme ekranlarında bu listeden seçim yapar, sunucu o egg ile kurulur. Sonradan hizmet sayfasından yazılımını değiştirebilir.

**Ürünler** sayfasında her paket için:
- RAM, disk, CPU, veritabanı, yedek ve port sayısını kutulara gir.
- "Seçilebilir yazılımlar"dan pakette sunulacakları işaretle ve varsayılanı seç. Hiçbirini işaretlemezsen o türdeki tüm açık yazılımlar sunulur.
- Fiyatları gir; "Kaydedince Polar'a da gönder" açıksa Polar ürünleri otomatik oluşur.
- Ana sayfa ürünleri her istekte veritabanından okur, değişiklik hemen görünür.

## 7. Subdomain (Cloudflare)

Müşteriler sunucu alırken `isim.play.hovanodes.com` gibi bir bağlantı adresi seçer.
- Cloudflare > My Profile > API Tokens: **Zone.DNS Edit** yetkili, sadece ilgili zone için token oluştur.
- Ayarlar > Cloudflare: token, Zone ID (alan adının Overview sayfasında) ve sonek (`play.hovanodes.com` gibi).
- Kurulum bitince A kaydı (node IP), port 25565 değilse `_minecraft._tcp` SRV kaydı otomatik açılır. Sunucu silinince kayıtlar da silinir.
- Kayıtlar DNS only (gri bulut) açılır, Minecraft trafiği Cloudflare proxy'sinden geçmez.

## 8. Hova AFK servisi (afk.hovanodes.com)

AFK bot motoru `afk/` klasöründe ayrı bir servis olarak çalışır, hesap Hova Nodes ile ortaktır.

```bash
cp afk/.env.example afk/.env
openssl rand -hex 32   # HOVA_SHARED_SECRET
nano afk/.env          # BASE_URL=https://afk.hovanodes.com, HOVA_PUBLIC_URL, HOVA_SHARED_SECRET, ADMIN_EMAILS boş kalabilir
```

- Ana `.env` içine `COOKIE_DOMAIN=.hovanodes.com` ekle (tek giriş için şart).
- Admin > AFK sistemi: iç adres `http://afk:3100` (Docker), genel adres `https://afk.hovanodes.com`, ortak anahtar `afk/.env` ile aynı.
- Nginx'te `afk.hovanodes.com` için `127.0.0.1:3100`'e proxy aç (`afk/deploy/nginx.conf` örneği, canlı görüntü için websocket başlıkları dahil).
- Giriş, kayıt ve ödeme Hova'dan yapılır. Paddle/Shopier değişkenlerini boş bırak.
- AFK planlarını satmak için Ürünler'de kategori "AFK bot planı", özellikler `{"afkPlan":"plus","bots":5}`. Ödeme gelince plan AFK servisinde açılır, askı/silmede ücretsize düşer.
- Plan limitleri (bot, sunucu, makro, proxy) Admin > AFK sistemi > "Plan limitleri" bağlantısından (Hova admin hesabınla otomatik giriş).

## 9. Pazar yeri, bakiye, deneme ve uyku

- **Pazar yeri:** Ayarlar > Pazar yeri: aç/kapat, komisyon %, en az para çekme, en büyük dosya. Ürünler Admin > Pazar yeri'nde onaylanır. Dosyalar `uploads` volume'unda durur.
- **Bakiye yükleme:** Polar'da tek seferlik ürünler oluştur (örn. $5, $10, $25), Ayarlar > `wallet.topupProducts` alanına `{"5":"prod_..","10":"prod_.."}` gir.
- **Para çekme:** Kullanıcı talep eder, tutar bakiyeden ayrılır. Admin ödemeyi elle yapar ve "Ödendi" işaretler ya da reddeder (bakiyeye iade).
- **Premium deneme:** Ayarlar > Deneme: süre (saat) ve kullanıcı başına bekleme günü. Süre bitince sunucu silinir.
- **Otomatik uyku:** Ücretsiz sunucuda belirlenen dakika oyuncu olmazsa sunucu kapanır, müşteri panelden "Uyandır" ile açar. Bağlanınca otomatik açılma için node'a bir uyandırma eklentisi/proxy gerekir.
- **Mod/eklenti kurma:** Modrinth'ten arama ve tek tık kurulum, ayar gerekmez.

## 10. Şirket bilgileri ve yasal sayfalar

Admin > Ayarlar > **Şirket bilgileri** bölümünde şirket unvanı (varsayılan Hova Network Ltd), Companies House şirket numarası,
kayıtlı ofis adresi, VAT ve ICO numarası ile iletişim e-postaları girilir. Bu bilgiler alt bilgide ve /kurumsal, /kullanim-sartlari,
/gizlilik, /cerez-politikasi, /iade-politikasi sayfalarında otomatik görünür. Boş bırakılan alanlar sayfalarda hiç gösterilmez.

Admin şifresini unuttuysan sunucuda:

```bash
cd /opt/hovanodes
docker compose run --rm migrate npm run -s admin:create -- senin@mailin YeniSifre123
```

Bu komut şifreyi sıfırlar ve 2FA'yı kapatır.

## Yedekleme

Veritabanını her gün yedekle:

```bash
docker compose exec -T postgres pg_dump -U hova hova | gzip > /root/yedek/hova-$(date +%F).sql.gz
```
