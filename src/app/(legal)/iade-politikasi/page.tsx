import { getCompany } from "@/lib/company";

export const metadata = { title: "İade ve iptal politikası" };

export default async function Refund() {
  const c = await getCompany();
  return (
    <>
      <h1>İade ve iptal politikası</h1>
      <p className="legal-meta">Son güncelleme: 8 Aralık 2026</p>
      <p className="legal-lead">
        Memnun kalmadığın bir hizmet için para ödemeye devam etmeni istemeyiz. İptal etmek her zaman panelden, birkaç tıkla mümkündür.
      </p>

      <h2>İptal</h2>
      <ul>
        <li>Herhangi bir hizmeti panelde hizmet sayfasından iptal edebilirsin. Ek bir onay veya telefon görüşmesi gerekmez.</li>
        <li>İptal ettiğinde otomatik yenileme durur, hizmet ödediğin dönemin sonuna kadar çalışmaya devam eder.</li>
        <li>Dönem bittiğinde hizmet kapatılır ve askı süresinin sonunda dosyaları silinir. Önemli dosyalarını önceden indir.</li>
      </ul>

      <h2>İlk siparişte para iadesi</h2>
      <p>
        Bir hizmeti <strong>ilk kez</strong> satın aldıysan, hizmet kurulduktan sonraki <strong>3 gün içinde</strong> talep etmen halinde ödediğin tutarın
        tamamını iade ederiz. Bunun için bir sebep belirtmen gerekmez.
      </p>

      <h2>İade yapılmayan durumlar</h2>
      <ul>
        <li>Yenileme ödemeleri (yenilemeden önce iptal etmeyi unuttuysan ve hizmeti kullanmadıysan, 48 saat içinde yazarsan değerlendiririz).</li>
        <li>Kullanım şartlarına aykırılık (madencilik, saldırı, spam vb.) nedeniyle askıya alınan veya kapatılan hizmetler.</li>
        <li>Pazar yerinde satın alınan ve indirilen dijital içerikler.</li>
        <li>Bakiye olarak yüklenmiş ve kullanılmış tutarlar.</li>
      </ul>

      <h2>Cayma hakkı</h2>
      <p>
        Dijital hizmetlerimiz sen talep ettiğin anda kurulup kullanıma açıldığı için, sipariş verirken hizmetin hemen başlamasını kabul etmiş olursun.
        Bu durumda yasal cayma hakkı, mevzuatın izin verdiği ölçüde yukarıdaki 3 günlük iade süresiyle sınırlıdır. Bu düzenleme tüketici olarak sahip
        olduğun zorunlu hakları ortadan kaldırmaz.
      </p>

      <h2>Kesintiler</h2>
      <p>
        Bizden kaynaklanan ve 24 saati aşan kesintilerde, etkilenen süre kadar hizmet süreni uzatırız ya da isteğine göre orantılı tutarı bakiyene ekleriz.
      </p>

      <h2>Nasıl talep edilir</h2>
      <ol>
        <li>Panelde &quot;Destek talepleri&quot; bölümünden yeni talep aç ve departman olarak &quot;Fatura&quot;yı seç.</li>
        <li>İade istediğin faturanın numarasını yaz.</li>
        <li>Onaylanan iadeler Polar üzerinden, ödemeyi yaptığın kartına 5 ila 10 iş günü içinde yansır.</li>
      </ol>
      <p>
        {c.legalEmail ? (
          <>
            Panele erişemiyorsan <a href={`mailto:${c.legalEmail}`}>{c.legalEmail}</a> adresine de yazabilirsin.
          </>
        ) : null}
      </p>
    </>
  );
}
