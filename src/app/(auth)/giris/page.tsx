import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthAlt, AuthHeading, AuthNotice } from "@/components/auth-ui";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Giriş yap", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; cikis?: string }> }) {
  const { next, cikis } = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(next && /^\/[a-z0-9/_-]*$/i.test(next) ? next : user.roleId ? "/admin" : "/panel");
  return (
    <>
      {cikis && <AuthNotice>Oturumun kapatıldı. Tekrar görüşmek üzere.</AuthNotice>}
      <AuthHeading title="Hesabına giriş yap">Sunucuların, faturaların ve destek taleplerin seni bekliyor.</AuthHeading>
      <LoginForm next={next} />
      <AuthAlt>
        Hova Nodes&apos;ta yeni misin?{" "}
        <Link href="/kayit" className="font-semibold text-foreground hover:underline">Ücretsiz hesap aç</Link>
      </AuthAlt>
    </>
  );
}
