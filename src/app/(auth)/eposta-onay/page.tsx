import Link from "next/link";
import { verifyEmailToken } from "../actions";

export const metadata = { title: "E-posta onayı", robots: { index: false } };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const ok = token ? await verifyEmailToken(token) : false;
  return (
    <div className="text-center">
      <h1 className="text-xl font-bold">{ok ? "E-postanız onaylandı" : "Link geçersiz"}</h1>
      <p className="mt-2 text-sm text-muted">
        {ok ? "Artık ücretsiz sunucunuzu alabilirsiniz." : "Linkin süresi dolmuş olabilir. Panelden yeni link isteyin."}
      </p>
      <Link href="/panel" className="mt-6 inline-block rounded-lg bg-accent px-4 py-2 text-sm font-medium text-background">
        Panele git
      </Link>
    </div>
  );
}
