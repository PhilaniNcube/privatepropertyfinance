"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClassName } from "./button-styles";
import { cn } from "@/lib/utils";

export function SubmitButton({
  children,
  pendingText = "Working…",
  variant = "primary",
  size = "md",
  className,
  disabled,
  title,
}: {
  children: ReactNode;
  pendingText?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  className?: string;
  disabled?: boolean;
  title?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      title={title}
      className={cn(buttonClassName({ variant, size }), className)}
    >
      {pending ? (
        <>
          <span
            className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
            aria-hidden="true"
          />
          {pendingText}
        </>
      ) : (
        children
      )}
    </button>
  );
}
