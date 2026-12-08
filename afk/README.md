# HovaAFK

Minecraft Java için 7/24 bulut AFK bot servisi. Site + panel + bot motoru + ödeme (Paddle & Shopier) tek bir Node.js uygulamasında.

## Neler var

- **Site**: Ana sayfa, fiyatlar, rehber, kullanım şartları / gizlilik / iade sayfaları (Paddle onayı için gerekli). Türkçe + İngilizce.
- **Panel**: Sunucu profilleri, bot ekleme (cracked veya Microsoft), başlat/durdur, canlı durum.
- **Bot sayfası**: Renkli canlı konsol, sohbet/komut gönderme, can/açlık/XP, konum, ping, oyuncu listesi, envanter (hotbar seç, eşya at), açık menü (GUI) tıklama, WASD hareket + bakış, sol/sağ tık basılı tutma.
- **Makrolar**: Tetikleyiciler (girişte, her doğuşta, her N saniyede, sohbette metin geçince, ölünce, elle) + eylem zinciri (mesaj, bekle, zıpla, eğil, vur, sağ tık, hotbar, bak, yürü, menü bekle, slota tıkla, menüyü kapat). "Auto GUI join" bununla yapılır.
- **Bot motoru**: Her bot ayrı process (biri çökerse diğerleri etkilenmez). Otomatik yeniden bağlanma (artan bekleme, ban mesajında durur), anti-AFK, Discord webhook, SOCKS5 proxy, sunucu yeniden başlayınca botlar kaldığı yerden devam eder.
- **Microsoft girişi**: Cihaz kodu (microsoft.com/link). Şifre hiç alınmaz.
- **Planlar**: Ücretsiz (1 bot, 12 saatte bir durur) / Starter / Plus / Pro. Limitler ve fiyatlar `src/plans.js` içinde.
- **Ödeme**: Paddle (kart, USD, otomatik yenilenen abonelik) + Shopier (TL, tek seferlik, süreye eklenir).
- **Yönetim**: Kullanıcılar, plan verme, yasaklama, şifre sıfırlama, çalışan botlar, siparişler, RAM/CPU durumu.
- **Güvenlik**: scrypt şifre, CSRF, oturum rotasyonu, hız sınırı, CSP, botların yerel/özel IP'lere bağlanması engelli, Cloudflare Turnstile (isteğe bağlı), IP başına günlük kayıt sınırı.

Paketler: `mineflayer`, `mineflayer-pathfinder` (yol bulma), `prismarine-viewer` + `express` + `socket.io` (canlı görüntü), `socks` (proxy). Veritabanı Node'un dahili SQLite'ı (ayrı kurulum yok).

---

## Kurulum (Ubuntu 22.04)

### 1. DNS
Domain sağlayıcında (veya Cloudflare'de) bir **A kaydı** oluştur: `afk.ornekdomain.com → sunucu IP`.
Cloudflare kullanıyorsan kurulum sırasında bulutu **gri** (DNS only) yap; SSL alındıktan sonra turuncuya çevirebilirsin.

### 2. Dosyaları sunucuya at
```bash
# kendi bilgisayarından
scp hovaafk.zip root@SUNUCU_IP:/root/
# sunucuda
cd /root && apt-get install -y unzip && unzip hovaafk.zip && cd hovaafk
```

### 3. Kur
```bash
sudo bash deploy/install.sh
```
Domain ve e-posta sorar; Node.js 22, nginx, SSL (Let's Encrypt), systemd servisini kurar ve siteyi başlatır.

### 4. Ayarla
```bash
sudo nano /opt/hovaafk/.env
sudo systemctl restart hovaafk
```
`ADMIN_EMAILS` içine kendi e-postanı yaz, sonra sitede o e-postayla kayıt ol → otomatik admin olursun.
(Sonradan admin yapmak için: `cd /opt/hovaafk && sudo -u hovaafk npm run admin -- ornek@mail.com`)

### Güncelleme
Yeni zip'i **üzerine yazarak** aç ve kurulumu tekrar çalıştır:
```bash
cd ~ && unzip -o hovaafk.zip && cd hovaafk && sudo bash deploy/install.sh
```
`-o` önemli: `unzip` "replace?" diye sorduğunda "n" / "None" seçilirse bazı dosyalar eski kalır. Kurulum `deploy/MANIFEST.sha256` ile dosyaları kontrol eder, eski/eksik dosya varsa durur ve hangileri olduğunu yazar. `.env` ve `data/` korunur, çalışan botlar yeniden bağlanır.

---

## Canlı oyun görüntüsü

Bot sayfasındaki **Görüntü** sekmesi, botun gözünden canlı 3D görüntüyü (prismarine-viewer) gösterir. Üzerine tıklayınca fare kilitlenir:
WASD yürü, Boşluk zıpla, Shift eğil, Ctrl koş, fareyle bak, sol/sağ tık, 1-9 veya tekerlekle hotbar, T ile sohbet, Esc ile bırak. Can, açlık, XP, hotbar ve sohbet ekranın üstünde gösterilir.

- Görüntü sunucusu sadece biri izlerken açılır, 3 dakika izleyen olmazsa kapanır (RAM/CPU tasarrufu).
- Her bot için 127.0.0.1 üzerinde `VIEWER_PORT_BASE` (varsayılan 31000) ile başlayan bir port kullanılır; dışarıya kapalıdır, site `/viewer/<bot>/` yolundan yetki kontrolüyle aktarır.
- Görüş mesafesi `.env` içinde `VIEWER_DISTANCE` (chunk, varsayılan 4). Artırmak sunucuda CPU'yu artırır.
- Hangi planlarda açık olduğu **Yönetim → Planlar** sayfasındaki "Canlı oyun içi görüntü" kutusuyla belirlenir (varsayılan: ücretli planlar).

## Oyun içi özellikler

- **Eşya görselleri:** Envanter, hotbar, sandık/fırın menüleri, üretim listesi ve menülerde eşyalar Minecraft dokularıyla gösterilir (bloklar 3D küp, büyülü eşyalarda parıltı, aletlerde dayanıklılık çubuğu, oyuncu kafalarında sunucudaki gerçek skin). Dokular `/mc-assets/<sürüm>/` adresinden servis edilir. Sıra: prismarine-viewer paketi → yerel önbellek (`data/mc-assets`) → uzaktan yedek (GitHub/jsDelivr, indirilen dosya önbelleğe yazılır). Uzaktan yedeği kapatmak için `.env` içine `MC_ASSETS_REMOTE=0`. Servis açılışında günlükte `[mc-assets] kaynak: … · yerel sürümler: …` satırı görünür.
- **Envanter (E):** Minecraft'taki düzen: zırh, karakter görünümü, sol el, 2x2 üretim ızgarası + sonuç, envanter ve hotbar. Sol tık al/bırak (imleçteki eşya fareyi takip eder), sağ tık eşya menüsü (giy, ye, ele al, at), elinde eşya varken sağ tık 1 tane bırakır, Shift+tık hızlı taşı, pencere dışına tık at. Kapatınca ızgaradaki eşyalar envantere döner.
- **Tab listesi:** Görüntüdeyken Tab'a basılı tut ya da "Oyuncular (Tab)" düğmesiyle sabitle; oyuncu kafaları, ping çubukları, sunucunun header/footer yazıları.
- **Menüler:** Sandık, fırın vb. açılınca konteyner + oyuncu envanteri birlikte görünür. Tık: al/bırak, sağ tık: yarısını al/1 bırak, Shift+tık: hızlı taşı, imleçteki eşyayı dışarı atma.
- **Üretim:** Envanterdeki malzemeyle yapılabilecek her şey listelenir (3x3 tarifler için 4 blok yakınında çalışma masası). Tık: 1 kez, Shift+tık: yapabildiği kadar.
- **Tıklamalar:** Sol tık vurur ya da bloğu kırar (basılı tut: sürekli kazma, cobble jeneratörü için), sağ tık sandık/kapı/düğme açar, elde blok varsa koyar, varlığa tıklarsa etkileşir/biner. Yay, kalkan, yemek gibi eşyalarda sağ tık basılı tutulur.
- **HUD:** Can, açlık, zırh, hava, XP, hotbar, action bar, title/subtitle, boss bar, scoreboard (sidebar), Tab oyuncu listesi (header/footer, ping), F3 bilgi ekranı, eşya adı, ölüm ekranı.
- **Otomasyon:** Oto ye, oto vur (sadece mob), oto balık, uyu/uyan, binekten in.
- **Git / takip et:** Koordinata yürü, listeden oyuncu takip et, AFK noktası kaydet ve oraya dön; "yeniden bağlanınca ya da ölünce AFK noktasına yürü" seçeneği. `mineflayer-pathfinder` kullanılır; blok kırma ve blok koyma kapalıdır, en fazla 5000 blok. Makrolarda "Koordinata git" ve "AFK noktasına dön" eylemleri. Hareket kontrolü olan planlarda açık.

## İstatistik, zamanlayıcı, toplu işlem

- **İstatistik sekmesi:** 7 günlük çevrim içi oranı ve süresi, kopma ve ölüm sayısı, 24 saatlik ortalama ping; 14 günlük çevrim içi süre grafiği, 24 saatlik ping ile can/açlık grafikleri (10 dakikalık ortalama) ve olay geçmişi (başlatıldı, bağlandı, koptu, öldü, hata, zamanlayıcı). Grafiklerin altında "Tablo görünümü" var. Dakikalık veriler 7 gün, olaylar 30 gün, günlük özetler 400 gün saklanır.
- **Yönetim → Genel:** 30 günlük gelir (TL ve USD ayrı), ödenen sipariş, yeni kayıt grafikleri ve 7 günlük çalışan/çevrim içi bot grafiği.
- **Zamanlayıcı:** Bot ayarlarında gün seçip başlatma ve/veya durdurma saati (bot başına 10 kural). Saat dilimi `.env` içinde `TIMEZONE` (varsayılan `Europe/Istanbul`). Planlarda "Zamanlayıcı" kutusuyla açılır; ücretsiz planda varsayılan kapalı (12 saat sınırını aşmasın diye).
- **Toplu işlem:** Panelde botları seçip (ya da hiç seçmeden hepsine) başlat, durdur, yeniden başlat.

## Tema

Minecraft esintili koyu tema: Pixelify Sans başlıklar, Rubik gövde yazısı, blok ızgaralı arka plan, çim şeridi ayırıcılar, eğimli (bevel) butonlar, bölütlü can/açlık/XP çubukları, açık gri klasik MC envanter ekranı, mor çerçeveli MC eşya ipuçları. Açılış sayfasındaki 3D bloklar ve özellik ikonları sunucudaki Minecraft dokularından gelir (doku yoksa renkli yedek görünür). Renkler `public/css/app.css` dosyasının başındaki değişkenlerde.

## Planlar ve ayarlar (Yönetim paneli)

- **Yönetim → Planlar**: plan ekle / düzenle / gizle / sil. Limitler (bot, sunucu, makro, oturum süresi), özellikler, TL ve USD fiyat, yıllık çarpan, Paddle price ID'leri buradan. Gizli planlar satılmaz, sadece senin atayabileceğin özel planlardır (VIP, partner vb.).
- **Yönetim → Kullanıcılar → Düzenle**: plan ata, +7/+30/+90/+365 gün ekle, bitiş tarihi, yasakla, şifre ver.
- **Yönetim → Ayarlar**: kayıtları aç/kapat, aynı anda çalışacak maksimum bot, tüm sayfalarda görünen duyuru, ödeme sağlayıcı durumu.

## Paddle (kartla ödeme)

1. Paddle hesabında **Catalog → Products** altında 3 ürün oluştur (Starter, Plus, Pro). Her birine aylık (ve istersen yıllık) **fiyat** ekle. Fiyatları `src/plans.js` içindeki `priceUSD` ile aynı tut.
2. Fiyat ID'lerini (`pri_...`) **Yönetim → Planlar → Düzenle** sayfasındaki Paddle alanlarına yapıştır. Yıllık fiyat girmezsen o planda Paddle yıllık seçeneği gizlenir.
3. **Developer tools → Authentication → Client-side tokens**: bir token oluştur → `PADDLE_CLIENT_TOKEN`.
4. **Developer tools → Notifications → New destination**:
   - URL: `https://DOMAININ/billing/paddle/webhook`
   - Olaylar: `transaction.completed`, `subscription.created`, `subscription.updated`, `subscription.canceled`, `subscription.past_due`, `subscription.paused`, `subscription.resumed`
   - Oluşan **secret key** → `PADDLE_WEBHOOK_SECRET`
5. **Checkout → Website approval**: domainini ekle. Paddle; fiyat sayfası, kullanım şartları, gizlilik ve iade sayfalarını ister — hepsi hazır (`/pricing`, `/terms`, `/privacy`, `/refund`). `.env` içindeki `LEGAL_NAME`, `LEGAL_ADDRESS`, `SUPPORT_EMAIL` alanlarını doldur.
6. **Checkout → Checkout settings → Default payment link**: `https://DOMAININ/billing` yaz.
7. Önce `PADDLE_ENV=sandbox` ile sandbox hesabından test et, sonra canlı hesabın bilgileriyle `production` yap.

Abonelik iptali ve kart değiştirme, kullanıcının **Hesap** sayfasındaki Paddle bağlantılarıyla yapılır.

## Shopier (TL ile ödeme)

Shopier'in yeni API'si **Kişisel Erişim Anahtarı (PAT)** ile çalışır; ayrı bir "hesaba erişim kodu" ya da secret gerekmez.

1. Shopier paneli → **Entegrasyonlar / API erişimi** → yeni **kişisel erişim anahtarı (PAT)** oluştur. Yetkilerde en az **Ürünler (okuma/yazma)**, **Siparişler (okuma)** ve **Webhook'lar** seçili olsun.
2. `.env` içine yaz:
   ```
   SHOPIER_PAT=buraya_anahtar
   SHOPIER_SHOP_SLUG=magaza_kullanici_adin
   ```
   `SHOPIER_SHOP_SLUG`, mağaza adresindeki ad (`shopier.com/magaza_kullanici_adin`).
3. `sudo systemctl restart hovaafk` → site açılırken sipariş webhook'unu (`order.created`) Shopier'e **kendisi kaydeder**. Durumu **Yönetim → Ayarlar → Ödeme sağlayıcıları** altında görürsün.

Nasıl çalışır: Müşteri "TL ile öde" dediğinde Shopier'de o sipariş için gizli, tek stoklu bir dijital ürün açılır ve müşteri ödeme sayfasına gider. Ödeme tamamlanınca Shopier webhook gönderir, plan otomatik tanımlanır, ürün silinir. 24 saat içinde ödenmeyen ürünler de otomatik silinir.

TL fiyatlar **Yönetim → Planlar** sayfasından ayarlanır (0 girersen o plan TL ile satılmaz).

---

## Kapasite (32 GB makine)

- Bot başına yaklaşık 100–150 MB RAM. Varsayılan `MAX_BOTS_GLOBAL=150` güvenli. Yük izledikten sonra 200'e kadar çıkarabilirsin.
- `MIN_FREE_MEMORY_MB` altında boş RAM kalırsa yeni bot başlatılmaz, kullanıcıya "sunucular dolu" mesajı çıkar.
- Tek sunucu IP'sinden çok sayıda bot aynı Minecraft sunucusuna girerse bazı sunucular IP limiti uygular. Pro/Plus kullanıcılar kendi SOCKS5 proxy'lerini girebilir.
- Yönetim sayfasında anlık RAM, yük ve çalışan bot sayısı görünür.

## Günlük kullanım

```bash
journalctl -u hovaafk -f                      # canlı log
sudo systemctl restart hovaafk                # yeniden başlat (botlar otomatik geri bağlanır)
cd /opt/hovaafk
sudo -u hovaafk npm run cli -- users          # son kullanıcılar
sudo -u hovaafk npm run cli -- plan mail@x.com pro 30     # 30 günlük Pro ver
sudo -u hovaafk npm run cli -- passwd mail@x.com YeniSifre123
```

**Yedek**: `/opt/hovaafk/data/` klasörünü yedekle (veritabanı + Microsoft oturumları). Örnek günlük yedek:
```bash
echo '0 4 * * * root tar czf /root/hovaafk-$(date +\%F).tgz -C /opt/hovaafk data' | sudo tee /etc/cron.d/hovaafk-backup
```

## Cloudflare arkasında

Turuncu bulut açıksa gerçek ziyaretçi IP'si için nginx'e Cloudflare IP aralıklarıyla `set_real_ip_from` + `real_ip_header CF-Connecting-IP;` ekle (kayıt/giriş hız sınırı IP'ye göre çalışır). Kayıtlarda bot koruması için Turnstile anahtarlarını `.env`'e yazman yeterli.

## Dosya yapısı

```
src/server.js          HTTP sunucusu, güvenlik başlıkları, CSRF
src/lib/web.js         küçük router + session + statik dosya
src/routes/            sayfalar, API, ödeme, yönetim
src/bots/manager.js    bot process yöneticisi (başlat/durdur/yeniden bağlan/limit)
src/bots/worker.js     tek bir mineflayer botu (anti-AFK, makrolar, envanter, GUI)
src/views/             HTML şablonları
src/i18n.js            TR/EN metinler
src/plans.js           plan limitleri ve fiyatlar
public/                CSS + tarayıcı JS
deploy/                install.sh, nginx, systemd
data/                  SQLite veritabanı + Microsoft oturumları (yedekle)
```

## Bilinen sınırlar

- Yalnızca Java Edition (Bedrock yok).
- E-postayla şifre sıfırlama yok; kullanıcı destekle iletişime geçer, admin panelden yeni şifre verirsin.
- Minecraft'ın çok yeni bir sürümü çıktığında destek `mineflayer` güncellemesine bağlıdır: `cd /opt/hovaafk && sudo -u hovaafk npm update mineflayer && sudo systemctl restart hovaafk`.
- Resmi bir Minecraft hizmeti değildir; kullanıcılar bağlandıkları sunucuların kurallarına uymakla yükümlüdür.
