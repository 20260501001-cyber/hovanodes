"use client";

import { useState, type ComponentProps } from "react";
import { Icon } from "./icons";
import { inputCls } from "./ui";

/** Göster/gizle düğmeli şifre alanı. */
export function PasswordInput(props: Omit<ComponentProps<"input">, "type">) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={show ? "text" : "password"} className={inputCls + " pr-11 " + (props.className ?? "")} />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center text-faint transition hover:text-foreground"
        aria-label={show ? "Şifreyi gizle" : "Şifreyi göster"}
        tabIndex={-1}
      >
        <Icon name={show ? "eyeOff" : "eye"} className="h-[18px] w-[18px]" />
      </button>
    </div>
  );
}
