"use client";

import { useActionState, type ReactNode } from "react";
import type { FormState } from "@/lib/form";
import { btnPrimary } from "./ui";

export function ActionForm({
  action,
  children,
  submit = "Kaydet",
  className = "space-y-4",
  buttonClass = btnPrimary,
  confirm,
}: {
  action: (prev: FormState, data: FormData) => Promise<FormState>;
  children?: ReactNode;
  submit?: string;
  className?: string;
  buttonClass?: string;
  confirm?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
      {state?.error && <p className="text-sm text-red-400">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-400">{state.ok}</p>}
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Bekleyin..." : submit}
      </button>
    </form>
  );
}
