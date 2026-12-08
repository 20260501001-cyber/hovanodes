import { getCompany } from "@/lib/company";

export const metadata = { title: "Çerez politikası" };

const COOKIES: [string, string, string][] = [
  ["hova_session", "Giriş yaptığında oturumunu açık tutar. Hova Nodes ve AFK paneli arasında ortak kullanılır.", "30 gün veya çıkış yapana kadar"],
  ["hova_currency (yerel depolama)", "Fiyatları TL ya da USD olarak görme tercihini hatırlar.", "Sen silene kadar"],
  ["Cloudflare Turnstile", "Kayıt formunda robot doğrulaması yapar. Yalnızca kayıt sayfasında yüklenir.", "Oturum boyunca"],
];

export default async function Cookies() {
  const c = await getCompany();
  return (
    <>
      <h1>Çerez politikası</h1>
      <p className="legal-meta">Son güncelleme: 8 Aralık 2026</p>
      <p className="legal-lead">
        {c.name} olarak sitemizde reklam, analiz veya takip çerezi kullanmıyoruz. Kullandığımız birkaç çerez, sitenin çalışması için zorunludur.
        Bu yüzden çerez onay penceresi göstermiyoruz.
      </p>
      <h2>Kullandığımız çerezler</h2>
      <table>
        <thead>
          <tr>
            <th>Ad</th>
            <th>Ne işe yarar</th>
            <th>Süre</th>
          </tr>
        </thead>
        <tbody>
          {COOKIES.map(([a, b, d]) => (
            <tr key={a}>
              <td className="font-medium text-foreground">{a}</td>
              <td>{b}</td>
              <td>{d}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Çerezleri nasıl kontrol edebilirsin</h2>
      <p>
        Tarayıcının ayarlarından çerezleri silebilir veya engelleyebilirsin. Oturum çerezini engellersen hesabına giriş yapamazsın, sitenin geri kalanı
        çalışmaya devam eder.
      </p>
      <h2>Ödeme sayfası</h2>
      <p>
        Ödeme yaptığında Polar&apos;ın ödeme sayfasına yönlendirilirsin. O sayfada kullanılan çerezler Polar&apos;ın kendi politikasına tabidir.
      </p>
    </>
  );
}
