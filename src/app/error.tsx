"use client";

import Link from "next/link";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex flex-1 items-center justify-center p-3 sm:p-4">
      <div className="shell-panel flex min-h-[60vh] w-full max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
        <p className="text-[14px] font-semibold text-muted">Beklenmeyen hata</p>
        <h1 className="mt-3 text-[28px] font-bold leading-tight tracking-tight sm:text-[40px]">Bir şeyler ters gitti.</h1>
        <p className="mt-4 max-w-md text-[16px] leading-relaxed text-muted">
          Sayfa yüklenirken bir sorun oluştu. Tekrar denemek çoğu zaman yeterli olur. Sorun sürerse destek ekibine aşağıdaki kodla yaz.
        </p>
        {error.digest && <code className="mt-4 rounded-lg bg-surface-2 px-3 py-1.5 font-mono text-sm text-muted">{error.digest}</code>}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button onClick={reset} className="btn-mc !h-10">Tekrar dene</button>
          <Link href="/panel" className="btn-mc-ghost !h-10">Panele dön</Link>
        </div>
      </div>
    </main>
  );
}
