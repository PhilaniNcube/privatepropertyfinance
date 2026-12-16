"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { buttonClassName } from "./button-styles";

export function CopyButton({
  text,
  label = "Copy outreach brief",
  className,
  variant = "secondary",
}: {
  text: string;
  label?: string;
  className?: string;
  variant?: "primary" | "secondary" | "ghost";
}) {
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
      window.setTimeout(() => setState("idle"), 2200);
    } catch {
      setState("error");
      window.setTimeout(() => setState("idle"), 2200);
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={buttonClassName({ variant, size: "md", className })}
    >
      {state === "copied" ? (
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {state === "copied"
        ? "Copied"
        : state === "error"
          ? "Copy failed"
          : label}
    </button>
  );
}
