import Link from "next/link";
import { getCompany } from "@/lib/company";

export const metadata = { title: "Kurumsal bilgiler" };

export default async function Company() {
  const c = await getCompany();
  const rows: [string, string | null][] = [
    ["Şirket unvanı", c.name],
    ["Şirket türü", "Private limited company (Ltd)"],
    ["Kayıt yeri", `${c.jurisdiction} (Companies House)`],
    ["Şirket numarası", c.number || null],
    ["Kayıtlı ofis adresi", c.address || null],
    ["VAT numarası", c.vat || null],
    ["ICO kayıt numarası", c.ico || null],
    ["E-posta", c.email || null],
    ["Telefon", c.phone || null],
  ];
  return (
    <>
      <h1>Kurumsal bilgiler</h1>
      <p className="legal-meta">Hova Nodes markasının arkasındaki şirket</p>
      <p className="legal-lead">
        Hova Nodes, {c.name} tarafından işletilen bir barındırma (hosting) markasıdır. Şirketimiz {c.jurisdiction} sicilinde kayıtlıdır ve Birleşik Krallık
        hukukuna tabidir. Hizmetlerimizi ağırlıklı olarak Türkiye&apos;deki oyunculara ve geliştiricilere sunuyoruz.
      </p>

      <h2>Şirket künyesi</h2>
      <table>
        <tbody>
          {rows
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <tr key={k}>
                <th className="w-[38%]">{k}</th>
                <td className="whitespace-pre-line">{v}</td>
              </tr>
            ))}
        </tbody>
      </table>

      <h2>Ne yapıyoruz</h2>
      <p>
        Minecraft oyun sunucusu, Discord bot barındırma, web hosting ve 7/24 çalışan AFK bot hizmetleri sunuyoruz. Tüm hizmetler tek bir müşteri
        paneli üzerinden satın alınır ve yönetilir. Sunucularımız kiralık altyapı üzerinde, kendi ekibimiz tarafından kurulur ve izlenir.
      </p>

      <h2>Ödemeler</h2>
      <p>
        Ödemeler, satıcı kaydı (Merchant of Record) olarak hareket eden Polar Software Inc. üzerinden alınır. Bu nedenle kart ekstrenizde Polar adı
        görünebilir ve satış vergileri Polar tarafından hesaplanıp tahsil edilir. Kart bilgileriniz şirketimize hiçbir zaman ulaşmaz.
      </p>

      <h2>Bize ulaşın</h2>
      <p>
        Hizmetinizle ilgili her konu için en hızlı yol, panelden destek talebi açmaktır. Hukuki bildirimler, kişisel veri talepleri ve kötüye kullanım
        şikâyetleri için {c.legalEmail ? <a href={`mailto:${c.legalEmail}`}>{c.legalEmail}</a> : "panel üzerinden destek talebi"} kullanılabilir.
        Diğer belgelerimiz için <Link href="/kullanim-sartlari">kullanım şartları</Link> ve <Link href="/gizlilik">gizlilik politikası</Link> sayfalarına bakabilirsiniz.
      </p>
    </>
  );
}
