"use client";

import { useEffect } from "react";
import { Icon } from "./icons";

/** "PDF olarak kaydet": tarayıcının yazdır penceresini açar. auto ise sayfa açılınca açar. */
export function PrintButton({ auto }: { auto?: boolean }) {
  useEffect(() => {
    if (auto) setTimeout(() => window.print(), 400);
  }, [auto]);
  return (
    <button onClick={() => window.print()} className="btn-mc no-print">
      <Icon name="download" /> PDF olarak indir
    </button>
  );
}
