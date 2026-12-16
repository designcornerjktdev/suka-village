"use client";

import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";

/** A password field with a button that shows or hides what was typed. Hidden at first. */
export default function PasswordInput(props: Omit<ComponentProps<"input">, "type">) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;

  return (
    <div className="ad-password">
      <input {...props} type={shown ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
        title={shown ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
        aria-controls={props.id}
      >
        <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}
