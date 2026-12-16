"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { buttonClassName } from "./button-styles";
import { inputClass, labelClass } from "./ui";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/users/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        let message = "Invalid email or password.";
        try {
          const data = (await response.json()) as {
            errors?: Array<{ message?: string }>;
            message?: string;
          };
          message = data.errors?.[0]?.message || data.message || message;
        } catch {
          // Use fallback message.
        }
        setError(message);
        setSubmitting(false);
        return;
      }

      router.replace("/leads");
      router.refresh();
    } catch {
      setError("Could not reach the sign-in service. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="lead-email" className={labelClass}>
          Email address
        </label>
        <input
          id="lead-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={inputClass}
          placeholder="you@privatepropertyfinance.com"
        />
      </div>
      <div>
        <label htmlFor="lead-password" className={labelClass}>
          Password
        </label>
        <input
          id="lead-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={inputClass}
          placeholder="Your CMS password"
        />
      </div>

      {error ? (
        <p
          role="alert"
          className="border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-xs font-medium text-[#B42318]"
        >
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className={buttonClassName({
          className: "h-10 w-full",
        })}
      >
        {submitting ? (
          <>
            <span
              className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent"
              aria-hidden="true"
            />
            Signing in…
          </>
        ) : (
          <>
            <LockKeyhole className="h-3.5 w-3.5" aria-hidden="true" />
            Open lead dashboard
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </>
        )}
      </button>
      <p className="text-center text-[11px] leading-relaxed text-ink/50">
        Use your Payload CMS account. Need access? Ask an administrator to
        invite you from the CMS.
      </p>
    </form>
  );
}
