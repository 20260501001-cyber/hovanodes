import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";

/** İkonlu kısa bilgi listesi (kurallar, avantajlar). */
export function InfoList({ items }: { items: [IconName, string, ReactNode][] }) {
  return (
    <ul className="space-y-4">
      {items.map(([icon, title, body]) => (
        <li key={title} className="flex gap-3.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted">
            <Icon name={icon} className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0 text-[14px]">
            <p className="font-semibold">{title}</p>
            <p className="mt-0.5 leading-relaxed text-muted">{body}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Büyük rakamlı özellik kutucuğu. */
export function SpecTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-panel px-4 py-4">
      <p className="text-[13px] text-muted">{label}</p>
      <p className="mt-1 text-[16px] font-semibold tracking-tight">{value}</p>
    </div>
  );
}
