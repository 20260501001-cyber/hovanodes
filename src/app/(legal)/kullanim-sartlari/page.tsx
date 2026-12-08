import Link from "next/link";
import { getCompany } from "@/lib/company";

export const metadata = { title: "Kullanım şartları" };

export default async function Terms() {
  const c = await getCompany();
  return (
    <>
      <h1>Kullanım şartları</h1>
      <p className="legal-meta">Son güncelleme: 8 Aralık 2026</p>
      <p className="legal-lead">
        Bu şartlar, Hova Nodes markası altında sunulan hizmetleri kullanırken {c.name} (&quot;Hova Nodes&quot;, &quot;biz&quot;) ile sen (&quot;müşteri&quot;) arasındaki
        sözleşmeyi oluşturur. Hesap açarak veya bir hizmet satın alarak bu şartları kabul etmiş olursun.
      </p>

      <h2>1. Hizmetler</h2>
      <p>
        Minecraft oyun sunucusu, Discord bot barındırma, web hosting, AFK bot ve bunlara bağlı ek hizmetler (alt alan adı, yedekleme, pazar yeri)
        sunuyoruz. Her paketin kaynakları (bellek, işlemci, disk) sipariş sayfasında yazdığı gibidir. Kaynaklar paylaşımlı altyapıda ayrılır ve
        &quot;sınırsız&quot; ifadesi kullanmayız.
      </p>

      <h2>2. Hesap</h2>
      <ul>
        <li>Hesap açmak için 13 yaşından büyük olman gerekir. 18 yaşından küçüksen ödeme yapmadan önce veli izni alman gerekir.</li>
        <li>Kayıt bilgilerinin doğru ve güncel olması senin sorumluluğundadır. Şifreni kimseyle paylaşma, iki adımlı doğrulamayı açmanı öneririz.</li>
        <li>Bir kişi yalnızca bir hesap açabilir. Ücretsiz hizmetten birden fazla hesapla yararlanmaya çalışmak hesapların kapatılmasına yol açar.</li>
      </ul>

      <h2>3. Ücretsiz sunucu</h2>
      <ul>
        <li>Her doğrulanmış hesaba bir ücretsiz Minecraft sunucusu verilir. Ücretsiz sunucuya çalışma süresi veya yedek garantisi verilmez.</li>
        <li>Oyuncu yokken sunucu uykuya geçebilir. Panele uzun süre girilmezse kapatılır, belirtilen süre boyunca hiç kullanılmazsa önceden e-postayla uyarılarak silinir.</li>
        <li>Ücretsiz sunucuların disk ve işlemci kullanımı daha sıkı sınırlarla izlenir.</li>
      </ul>

      <h2>4. Ödeme, yenileme ve fiyatlar</h2>
      <ul>
        <li>Fiyatlar ABD doları (USD) üzerindendir. Türk lirası tutarlar güncel kurla yaklaşık olarak gösterilir.</li>
        <li>Ödemeler satıcı kaydı olarak hareket eden Polar üzerinden alınır. Vergiler ödeme sayfasında ayrıca gösterilir.</li>
        <li>Abonelikler seçtiğin dönemin sonunda aynı ödeme yöntemiyle otomatik olarak yenilenir. Yenilemeyi istediğin zaman panelden kapatabilirsin.</li>
        <li>Ödeme alınamazsa hizmet vade tarihinden sonra askıya alınır, askıdan belirli bir süre sonra da verileriyle birlikte silinir. Süreler panelde ve hatırlatma e-postalarında yazar.</li>
        <li>Fiyat değişiklikleri bir sonraki yenileme döneminden itibaren geçerli olur ve en az 14 gün önceden bildirilir.</li>
      </ul>

      <h2>5. Kabul edilebilir kullanım</h2>
      <p>Aşağıdakiler hiçbir hizmetimizde yapılamaz:</p>
      <ul>
        <li>Kripto para madenciliği veya işlemciyi sürekli tam kapasite kullanmaya yönelik yazılımlar.</li>
        <li>DDoS, port tarama, kaba kuvvet saldırısı veya başka sistemlere yönelik her türlü saldırı aracı.</li>
        <li>Açık proxy, VPN çıkış noktası, Tor çıkış düğümü veya toplu e-posta (spam) gönderimi.</li>
        <li>Telif hakkıyla korunan içeriğin izinsiz dağıtımı, kimlik avı (phishing) sayfaları, kötü amaçlı yazılım barındırma.</li>
        <li>Birleşik Krallık veya Türkiye mevzuatına aykırı her türlü içerik.</li>
        <li>Diğer müşterilerin hizmetini etkileyecek ölçüde kaynak tüketimi, diski doldurmaya yönelik kullanım.</li>
      </ul>
      <p>
        Sistemlerimiz bu tür kullanımları otomatik olarak tespit eder. Ciddi durumlarda hizmet önceden bildirim yapılmadan askıya alınabilir.
        Tekrarlanan veya ağır ihlallerde hesap kapatılır ve kalan süre için iade yapılmaz.
      </p>

      <h2>6. Verilerin ve yedekler</h2>
      <p>
        Sunucundaki dosyalar sana aittir. Ücretli paketlerde panelden yedek alabilirsin, ancak önemli verilerinin ayrıca kendi bilgisayarında
        bir kopyasını tutmanı öneririz. Hizmet sona erdiğinde veriler kalıcı olarak silinir ve geri getirilemez.
      </p>

      <h2>7. Pazar yeri</h2>
      <p>
        Pazar yerinde satılan eklenti, harita ve benzeri dosyalar satıcıları tarafından yüklenir. Satıcı, sattığı içeriğin hakkına sahip olduğunu
        kabul eder. Hova Nodes yalnızca aracılık eder ve satışlardan panelde yazan oranda komisyon alır. İhlal bildirimleri için destek talebi açabilirsin.
      </p>

      <h2>8. Hizmet sürekliliği ve sorumluluk</h2>
      <p>
        Hizmetlerin kesintisiz çalışması için makul özeni gösteririz, ancak planlı bakım, altyapı sağlayıcısı arızaları veya saldırılar nedeniyle
        kesinti yaşanabilir. Yasaların izin verdiği ölçüde, dolaylı zararlardan, kâr kaybından ve veri kaybından sorumlu değiliz. Herhangi bir talepte
        sorumluluğumuz, talebe konu hizmet için son 3 ayda ödediğin tutarla sınırlıdır. Bu sınırlama, kanunen sınırlanamayacak sorumlulukları etkilemez.
      </p>

      <h2>9. Fesih</h2>
      <p>
        Hizmetini istediğin zaman panelden iptal edebilirsin. İptal, ödenmiş dönemin sonunda geçerli olur. Bu şartlara aykırılık durumunda hizmeti
        askıya alma veya sonlandırma hakkımız saklıdır. Para iadesi koşulları <Link href="/iade-politikasi">iade ve iptal politikasında</Link> yazar.
      </p>

      <h2>10. Değişiklikler</h2>
      <p>
        Bu şartları zaman zaman güncelleyebiliriz. Önemli değişiklikleri yürürlüğe girmeden en az 14 gün önce e-posta veya panel duyurusuyla bildiririz.
        Değişiklikten sonra hizmeti kullanmaya devam etmen yeni şartları kabul ettiğin anlamına gelir.
      </p>

      <h2>11. Uygulanacak hukuk</h2>
      <p>
        Bu sözleşme İngiltere ve Galler hukukuna tabidir. Tüketici olarak ikamet ettiğin ülkenin sana tanıdığı zorunlu haklar saklıdır ve bu haklar
        için kendi ülkendeki mahkemelere veya tüketici hakem heyetlerine başvurabilirsin.
      </p>

      <h2>12. İletişim</h2>
      <p>
        Sorularını panelden destek talebi açarak iletebilirsin.
        {c.legalEmail && (
          <>
            {" "}Hukuki bildirimler için: <a href={`mailto:${c.legalEmail}`}>{c.legalEmail}</a>.
          </>
        )}
      </p>
    </>
  );
}
