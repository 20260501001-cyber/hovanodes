import Image from "next/image";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-8 flex items-center justify-center gap-2 font-semibold">
          <Image src="/logo.png" alt="Hova Nodes" width={40} height={40} className="rounded-lg" />
          Hova Nodes
        </Link>
        <div className="rounded-2xl border border-border bg-surface p-8">{children}</div>
      </div>
    </main>
  );
}
