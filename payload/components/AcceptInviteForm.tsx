"use client";

import { useState, type FormEvent } from "react";

export function AcceptInviteForm({
  token,
  email,
}: {
  token: string;
  email: string;
}) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/users/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          token,
          password,
        }),
      });

      const data = (await response.json()) as {
        errors?: Array<{ message?: string }>;
        message?: string;
      };

      if (!response.ok) {
        const message =
          data.errors?.[0]?.message ||
          data.message ||
          "This invitation link is invalid or has expired.";
        setError(message);
        return;
      }

      window.location.assign("/admin");
    } catch {
      setError("Network error while activating your account. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="ppf-accept-form" onSubmit={handleSubmit}>
      <label className="ppf-invite-field">
        <span className="ppf-invite-field__label">Email</span>
        <input
          type="email"
          value={email}
          readOnly
          disabled
          className="ppf-invite-input"
        />
      </label>

      <label className="ppf-invite-field">
        <span className="ppf-invite-field__label">New password</span>
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="At least 8 characters"
          className="ppf-invite-input"
          disabled={submitting}
        />
      </label>

      <label className="ppf-invite-field">
        <span className="ppf-invite-field__label">Confirm password</span>
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          placeholder="Re-enter your password"
          className="ppf-invite-input"
          disabled={submitting}
        />
      </label>

      {error ? (
        <div className="ppf-invite-alert ppf-invite-alert--error" role="alert">
          {error}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="ppf-invite-btn ppf-invite-btn--primary ppf-invite-btn--full"
      >
        {submitting ? "Activating account..." : "Set Password & Sign In"}
      </button>
    </form>
  );
}
