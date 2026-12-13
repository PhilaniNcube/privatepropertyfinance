"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type InviteResponse = {
  user: {
    id: number | string;
    email: string;
    name: string | null;
    role: "admin" | "editor";
    inviteStatus: string;
  };
  inviteUrl: string;
  emailSent: boolean;
  emailNote?: string;
  expiresAt: string;
  error?: string;
};

export function InviteUserPanelClient() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"editor" | "admin">("editor");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InviteResponse | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setResult(null);
    setCopied(false);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter an email address.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/users/invite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          email: trimmedEmail,
          name: name.trim() || undefined,
          role,
        }),
      });

      const data = (await response.json()) as InviteResponse & {
        error?: string;
      };

      if (!response.ok) {
        setError(data.error || "Could not create invitation.");
        return;
      }

      setResult(data);
      setEmail("");
      setName("");
      setRole("editor");
      router.refresh();
    } catch {
      setError("Network error while sending invitation. Please try again.");
    } finally {
      setSubmitting(false);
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
    <section className="ppf-invite-panel" aria-label="Invite a CMS user">
      <div className="ppf-invite-panel__header">
        <div>
          <h2 className="ppf-invite-panel__title">Invite a team member</h2>
          <p className="ppf-invite-panel__subtitle">
            Self-signup is disabled. Invited users receive a single-use 7-day
            link to set their password and access the CMS.
          </p>
        </div>
      </div>

      <form className="ppf-invite-form" onSubmit={handleSubmit}>
        <div className="ppf-invite-form__grid">
          <label className="ppf-invite-field">
            <span className="ppf-invite-field__label">Email address *</span>
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="colleague@privatepropertyfinance.com"
              className="ppf-invite-input"
              disabled={submitting}
            />
          </label>

          <label className="ppf-invite-field">
            <span className="ppf-invite-field__label">Full name</span>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Optional"
              className="ppf-invite-input"
              disabled={submitting}
            />
          </label>

          <label className="ppf-invite-field">
            <span className="ppf-invite-field__label">Role</span>
            <select
              value={role}
              onChange={(event) =>
                setRole(event.target.value === "admin" ? "admin" : "editor")
              }
              className="ppf-invite-input"
              disabled={submitting}
            >
              <option value="editor">Editor (Content only)</option>
              <option value="admin">Admin (Full access & invites)</option>
            </select>
          </label>

          <div className="ppf-invite-form__actions">
            <button
              type="submit"
              className="ppf-invite-btn ppf-invite-btn--primary"
              disabled={submitting}
            >
              {submitting ? "Sending..." : "Send Invitation"}
            </button>
          </div>
        </div>
      </form>

      {error ? (
        <div className="ppf-invite-alert ppf-invite-alert--error" role="alert">
          {error}
        </div>
      ) : null}

      {result ? (
        <div
          className="ppf-invite-alert ppf-invite-alert--success"
          role="status"
        >
          <p className="ppf-invite-alert__message">
            <strong>{result.user.email}</strong> added as{" "}
            <strong>{result.user.role}</strong>.{" "}
            {result.emailSent
              ? "Invitation email sent."
              : result.emailNote || "Copy and share the invite link below."}
          </p>
          <div className="ppf-invite-copy-row">
            <input
              type="text"
              readOnly
              value={result.inviteUrl}
              onFocus={(event) => event.currentTarget.select()}
              className="ppf-invite-input ppf-invite-input--mono"
              aria-label="Invitation URL"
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
    </section>
  );
}
