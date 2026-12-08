"use client";

import Script from "next/script";
import { useEffect, useState } from "react";

/** Cihaz parmak izi: çoklu hesap tespiti için kaba bir özet (gizli input). */
export function FingerprintInput() {
  const [hash, setHash] = useState("");
  useEffect(() => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.textBaseline = "top";
      ctx.font = "14px Arial";
      ctx.fillText("Hova Nodes ✓ 2026", 2, 2);
    }
    const raw = [
      navigator.userAgent,
      navigator.language,
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      screen.width + "x" + screen.height + "x" + screen.colorDepth,
      navigator.hardwareConcurrency,
      canvas.toDataURL(),
    ].join("|");
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw)).then((buf) => {
      setHash(Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join(""));
    });
  }, []);
  return <input type="hidden" name="device" value={hash} />;
}

/** Cloudflare Turnstile. Site anahtarı yoksa hiçbir şey göstermez. */
export function Turnstile({ siteKey }: { siteKey: string }) {
  if (!siteKey) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
      {/* Yüklenince sayfa kaymasın diye widget yüksekliği baştan ayrılır */}
      <div className="cf-turnstile min-h-[65px]" data-sitekey={siteKey} data-theme="dark" />
    </>
  );
}
