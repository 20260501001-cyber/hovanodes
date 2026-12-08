import Link from "next/link";
import { AuthHeading } from "@/components/auth-ui";
import { verifyEmailToken } from "../actions";

export const metadata = { title: "E-posta onayı", robots: { index: false } };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const ok = token ? await verifyEmailToken(token) : false;
  return ok ? (
    <>
      <AuthHeading title="E-posta adresin onaylandı" icon="check">
        Hesabın artık tamamen aktif. Panele geçip ücretsiz Minecraft sunucunu kurabilir ya da bir paket seçebilirsin.
      </AuthHeading>
      <div className="flex flex-wrap gap-3">
        <Link href="/panel/ucretsiz" className="btn-mc !h-10">Ücretsiz sunucumu kur</Link>
        <Link href="/panel" className="btn-mc-ghost !h-10">Panele git</Link>
      </div>
    </>
  ) : (
    <>
      <AuthHeading title="Bu link artık geçerli değil" icon="mail">
        Onay linkleri güvenlik için bir süre sonra geçersiz olur ya da daha önce kullanılmış olabilir. Panele giriş yapınca üstteki uyarıdan yeni bir onay e-postası isteyebilirsin.
      </AuthHeading>
      <div className="flex flex-wrap gap-3">
        <Link href="/panel" className="btn-mc !h-10">Panele git</Link>
        <Link href="/giris" className="btn-mc-ghost !h-10">Giriş yap</Link>
      </div>
    </>
  );
}
