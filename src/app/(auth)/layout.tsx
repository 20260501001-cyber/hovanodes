import Image from "next/image";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-[440px]">
        <Link href="/" className="mb-8 flex items-center justify-center gap-2.5">
          <Image src="/logo.png" alt="Hova Nodes" width={44} height={44} className="rounded-xl" />
          <span className="text-[22px] font-extrabold tracking-tight">HovaNodes</span>
        </Link>
        <div className="shell-panel p-7 sm:p-9 [&_h1]:text-[28px] [&_h1]:font-bold [&_h1]:tracking-tight">{children}</div>
        <p className="mt-6 text-center text-sm text-faint">
          <Link href="/" className="hover:text-foreground">Ana sayfaya dön</Link>
        </p>
      </div>
    </main>
  );
}
