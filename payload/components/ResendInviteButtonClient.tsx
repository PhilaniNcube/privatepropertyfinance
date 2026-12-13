"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type ResendResponse = {
  inviteUrl: string;
  emailSent: boolean;
  emailNote?: string;
  error?: string;
};

export function ResendInviteButtonClient({
  userId,
  email,
}: {
  userId: number | string;
  email: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ResendResponse | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleResend() {
    setLoading(true);
    setError(null);
    setResult(null);
    setCopied(false);

    try {
      const response = await fetch("/api/users/resend-invite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ userId }),
      });

      const data = (await response.json()) as ResendResponse;
      if (!response.ok) {
        setError(data.error || "Failed to resend invitation.");
        return;
      }

      setResult(data);
      router.refresh();
    } catch {
      setError("Network error while resending invitation.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!result?.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(result.inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="ppf-resend-card">
      <p className="ppf-resend-card__title">Pending Invitation</p>
      <p className="ppf-resend-card__text">
        {email ? `${email} has` : "This user has"} not set a password yet.
        Resending generates a fresh 7-day link and invalidates the previous one.
        Delete this user to revoke the invitation.
      </p>

      <button
        type="button"
        onClick={handleResend}
        disabled={loading}
        className="ppf-invite-btn ppf-invite-btn--primary ppf-invite-btn--full"
      >
        {loading ? "Resending..." : "Resend Invitation"}
      </button>

      {error ? (
        <p className="ppf-resend-card__error" role="alert">
          {error}
        </p>
      ) : null}

      {result ? (
        <div className="ppf-resend-card__success" role="status">
          <p className="ppf-resend-card__status">
            {result.emailSent
              ? "Fresh invitation email sent."
              : result.emailNote || "Fresh invite link ready below."}
          </p>
          <div className="ppf-invite-copy-row ppf-invite-copy-row--stacked">
            <input
              type="text"
              readOnly
              value={result.inviteUrl}
              onFocus={(event) => event.currentTarget.select()}
              className="ppf-invite-input ppf-invite-input--mono"
              aria-label="New invitation URL"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="ppf-invite-btn ppf-invite-btn--secondary"
            >
              {copied ? "Copied!" : "Copy link"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
