import Link from "next/link";
import { getCompany } from "@/lib/company";

export const metadata = { title: "Gizlilik politikası" };

const DATA: [string, string, string][] = [
  ["Hesap bilgileri", "Ad soyad, e-posta adresi, şifrenin geri döndürülemez özeti", "Sözleşmenin ifası"],
  ["Güvenlik kayıtları", "IP adresi, giriş zamanları, tarayıcı/cihaz özeti", "Meşru menfaat (dolandırıcılık ve çoklu hesap önleme)"],
  ["Hizmet verileri", "Satın alınan hizmetler, sunucu adları, alan adları, kaynak kullanımı", "Sözleşmenin ifası"],
  ["Destek yazışmaları", "Destek taleplerinde yazdıkların ve eklediğin dosyalar", "Sözleşmenin ifası"],
  ["Fatura kayıtları", "Sipariş, tutar, ödeme tarihi (kart bilgisi değil)", "Hukuki yükümlülük"],
];

const PROCESSORS: [string, string][] = [
  ["Polar Software Inc.", "Ödeme alma ve faturalama (satıcı kaydı)"],
  ["Resend", "Hesap ve fatura e-postalarının gönderimi"],
  ["Cloudflare", "DNS, alt alan adları, saldırı koruması ve robot doğrulaması"],
  ["Sunucu altyapı sağlayıcıları", "Sunucularının fiziksel olarak barındırılması"],
];

export default async function Privacy() {
  const c = await getCompany();
  const contact = c.legalEmail ? <a href={`mailto:${c.legalEmail}`}>{c.legalEmail}</a> : "panelden açacağın destek talebi";
  return (
    <>
      <h1>Gizlilik politikası</h1>
      <p className="legal-meta">Son güncelleme: 8 Aralık 2026</p>
      <p className="legal-lead">
        Kişisel verilerini yalnızca hizmeti sunmak, hesabını korumak ve yasal yükümlülüklerimizi yerine getirmek için kullanıyoruz. Verilerini satmıyoruz,
        reklam amacıyla kimseyle paylaşmıyoruz.
      </p>

      <h2>Veri sorumlusu</h2>
      <p>
        Verilerinin sorumlusu {c.jurisdiction} sicilinde kayıtlı {c.name}&apos;dir
        {c.number ? ` (şirket no. ${c.number})` : ""}
        {c.ico ? `, ICO kayıt no. ${c.ico}` : ""}. Verilerin Birleşik Krallık Genel Veri Koruma Tüzüğü (UK GDPR), 2018 tarihli Data Protection Act ve
        Türkiye&apos;de yaşayan kullanıcılar için 6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) kapsamında işlenir.
      </p>

      <h2>Hangi verileri, neden işliyoruz</h2>
      <table>
        <thead>
          <tr>
            <th>Veri</th>
            <th>İçerik</th>
            <th>Hukuki dayanak</th>
          </tr>
        </thead>
        <tbody>
          {DATA.map(([a, b, d]) => (
            <tr key={a}>
              <td className="font-medium text-foreground">{a}</td>
              <td>{b}</td>
              <td>{d}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4">
        Kart bilgilerin bize hiçbir zaman ulaşmaz. Ödeme sayfası doğrudan Polar tarafından sunulur.
      </p>

      <h2>Kimlerle paylaşıyoruz</h2>
      <p>Verilerini yalnızca hizmetin çalışması için gereken ölçüde, aşağıdaki hizmet sağlayıcılarla paylaşırız:</p>
      <table>
        <tbody>
          {PROCESSORS.map(([a, b]) => (
            <tr key={a}>
              <td className="w-[40%] font-medium text-foreground">{a}</td>
              <td>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4">
        Bu sağlayıcıların bir kısmı Birleşik Krallık ve Türkiye dışında (örneğin ABD&apos;de) bulunur. Bu aktarımlar standart sözleşme maddeleri veya
        yeterlilik kararları gibi yasal güvencelere dayanır. Yasal bir zorunluluk olmadıkça verilerini kamu kurumlarıyla paylaşmayız.
      </p>

      <h2>Ne kadar süre saklıyoruz</h2>
      <ul>
        <li>Hesap bilgileri: hesabın açık kaldığı sürece. Hesabını sildiğinde 30 gün içinde silinir.</li>
        <li>Fatura kayıtları: Birleşik Krallık mevzuatı gereği 6 yıl.</li>
        <li>Güvenlik kayıtları: en fazla 2 yıl.</li>
        <li>Sunucu dosyaları: hizmet sona erdikten sonra askı süresi dolunca kalıcı olarak silinir.</li>
      </ul>

      <h2>Hakların</h2>
      <p>UK GDPR ve KVKK kapsamında şu haklara sahipsin:</p>
      <ul>
        <li>Hakkında hangi verileri işlediğimizi öğrenmek ve bir kopyasını almak,</li>
        <li>Yanlış verilerin düzeltilmesini, gereksiz olanların silinmesini istemek,</li>
        <li>Meşru menfaate dayanan işlemelere itiraz etmek, işlemenin kısıtlanmasını istemek,</li>
        <li>Verilerini taşınabilir bir biçimde almak.</li>
      </ul>
      <p>
        Taleplerini {contact} üzerinden iletebilirsin. En geç 30 gün içinde yanıt veririz. Yanıtımızdan memnun kalmazsan Birleşik Krallık&apos;ta
        Information Commissioner&apos;s Office&apos;e (ico.org.uk), Türkiye&apos;de Kişisel Verileri Koruma Kurumu&apos;na şikâyette bulunabilirsin.
      </p>

      <h2>Güvenlik</h2>
      <p>
        Şifreler geri döndürülemez biçimde saklanır, bağlantı ayarları ve gizli anahtarlar şifrelenir, tüm trafik HTTPS üzerinden taşınır.
        Hesabın için iki adımlı doğrulamayı açabilirsin.
      </p>

      <h2>Çerezler</h2>
      <p>
        Yalnızca oturumunu açık tutmak ve para birimi tercihini hatırlamak için zorunlu çerezler kullanırız. Ayrıntılar <Link href="/cerez-politikasi">çerez politikasında</Link>.
      </p>
    </>
  );
}
