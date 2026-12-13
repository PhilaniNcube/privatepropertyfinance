import crypto from "node:crypto";
import type { PayloadRequest } from "payload";

export const INVITE_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;
export const INVITE_EXPIRY_DAYS = 7;

export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function getAdminBaseURL(req?: PayloadRequest): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  if (req) {
    const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const host = forwardedHost || req.headers.get("host")?.trim();
    if (host) {
      const forwardedProto = req.headers
        .get("x-forwarded-proto")
        ?.split(",")[0]
        ?.trim();
      let protocol = forwardedProto || "http";
      if (!forwardedProto && req.url) {
        try {
          protocol = new URL(req.url).protocol.replace(/:$/, "") || "http";
        } catch {
          protocol = "http";
        }
      }
      return `${protocol}://${host}`.replace(/\/+$/, "");
    }
  }

  return "http://localhost:3000";
}

export function buildAcceptInviteURL(baseUrl: string, token: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return `${cleanBase}/admin/accept-invite/${encodeURIComponent(token)}`;
}

export function buildResetPasswordURL(baseUrl: string, token: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return `${cleanBase}/admin/reset/${encodeURIComponent(token)}`;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderEmailShell({
  preheader,
  title,
  bodyHtml,
  ctaLabel,
  ctaUrl,
  footerHtml,
}: {
  preheader: string;
  title: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  footerHtml: string;
}): string {
  const safePreheader = escapeHtml(preheader);
  const safeTitle = escapeHtml(title);
  const safeCtaLabel = escapeHtml(ctaLabel);
  const safeCtaUrl = escapeHtml(ctaUrl);

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F7F6F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181B;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${safePreheader}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F6F2;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E4E2DC;border-radius:8px;overflow:hidden;">
            <tr>
              <td style="background-color:#00332E;padding:24px 32px;">
                <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#A7D7CE;font-weight:600;">Private Property Finance</div>
                <div style="font-size:20px;line-height:1.3;color:#FFFFFF;font-weight:600;margin-top:6px;">${safeTitle}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;font-size:15px;line-height:1.6;color:#18181B;">
                ${bodyHtml}
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:28px 0;">
                  <tr>
                    <td style="border-radius:6px;background-color:#00332E;">
                      <a href="${safeCtaUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;">${safeCtaLabel}</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 12px 0;font-size:13px;color:#52525B;">If the button above does not work, copy and paste this link into your browser:</p>
                <p style="margin:0;font-size:13px;word-break:break-all;color:#005249;">
                  <a href="${safeCtaUrl}" style="color:#005249;text-decoration:underline;">${safeCtaUrl}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px;background-color:#F7F6F2;border-top:1px solid #E4E2DC;font-size:12px;line-height:1.5;color:#52525B;">
                ${footerHtml}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function buildInviteEmail({
  recipientName,
  inviterName,
  role,
  inviteUrl,
  expiresInDays = INVITE_EXPIRY_DAYS,
}: {
  recipientName?: string;
  inviterName?: string;
  role: "admin" | "editor";
  inviteUrl: string;
  expiresInDays?: number;
}): { subject: string; html: string; text: string } {
  const greetingName = recipientName?.trim() || "there";
  const roleLabel = role === "admin" ? "Admin" : "Editor";
  const inviterPhrase = inviterName?.trim()
    ? `${escapeHtml(inviterName.trim())} has`
    : "An administrator has";
  const inviterPlain = inviterName?.trim()
    ? `${inviterName.trim()} has`
    : "An administrator has";

  const subject = "You're invited to the Private Property Finance CMS";
  const html = renderEmailShell({
    preheader: `Accept your ${roleLabel} invitation to Private Property Finance CMS.`,
    title: "CMS Admin Panel Invitation",
    bodyHtml: `
      <p style="margin:0 0 16px 0;">Hi ${escapeHtml(greetingName)},</p>
      <p style="margin:0 0 16px 0;">${inviterPhrase} invited you to join the <strong>Private Property Finance</strong> CMS admin panel as an <strong>${escapeHtml(roleLabel)}</strong>.</p>
      <p style="margin:0;">Click the button below to choose your password and activate your account. This invitation link expires in ${expiresInDays} days and can only be used once.</p>
    `,
    ctaLabel: "Accept Invitation & Set Password",
    ctaUrl: inviteUrl,
    footerHtml:
      "If you were not expecting this invitation, you can safely ignore this email — no account access is granted until you set a password.",
  });

  const text = [
    `Hi ${greetingName},`,
    "",
    `${inviterPlain} invited you to join the Private Property Finance CMS admin panel as an ${roleLabel}.`,
    "",
    `Accept your invitation and set your password using this link (valid for ${expiresInDays} days, single-use):`,
    inviteUrl,
    "",
    "If you were not expecting this invitation, you can safely ignore this email.",
  ].join("\n");

  return { subject, html, text };
}

export function buildResetPasswordEmail({
  recipientName,
  resetUrl,
}: {
  recipientName?: string;
  resetUrl: string;
}): { subject: string; html: string; text: string } {
  const greetingName = recipientName?.trim() || "there";
  const subject = "Reset your password | Private Property Finance CMS";
  const html = renderEmailShell({
    preheader: "Reset your Private Property Finance CMS password.",
    title: "Password Reset Request",
    bodyHtml: `
      <p style="margin:0 0 16px 0;">Hi ${escapeHtml(greetingName)},</p>
      <p style="margin:0;">We received a request to reset your Private Property Finance CMS password. Click the button below to set a new password.</p>
    `,
    ctaLabel: "Reset Password",
    ctaUrl: resetUrl,
    footerHtml:
      "If you did not request a password reset, you can safely ignore this email.",
  });

  const text = [
    `Hi ${greetingName},`,
    "",
    "We received a request to reset your Private Property Finance CMS password.",
    "",
    `Reset your password here: ${resetUrl}`,
    "",
    "If you did not request a password reset, you can safely ignore this email.",
  ].join("\n");

  return { subject, html, text };
}
