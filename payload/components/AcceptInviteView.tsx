import { MinimalTemplate } from "@payloadcms/next/templates";
import Link from "next/link";
import type { AdminViewServerProps } from "payload";
import { AcceptInviteForm } from "./AcceptInviteForm";

export async function AcceptInviteView({
  initPageResult,
  params,
  searchParams,
}: AdminViewServerProps) {
  const {
    req: { payload, user },
  } = initPageResult;

  if (user) {
    return (
      <MinimalTemplate className="ppf-accept-invite">
        <div className="ppf-accept-card">
          <p className="ppf-accept-card__eyebrow">Private Property Finance CMS</p>
          <h1 className="ppf-accept-card__title">Already signed in</h1>
          <p className="ppf-accept-card__body">
            You are currently signed in as <strong>{user.email}</strong>. Sign
            out first if you need to accept an invitation for a different
            account.
          </p>
          <div className="ppf-accept-card__actions">
            <Link
              href="/admin"
              className="ppf-invite-btn ppf-invite-btn--primary"
            >
              Go to CMS Dashboard
            </Link>
            <Link
              href="/admin/logout"
              className="ppf-invite-btn ppf-invite-btn--secondary"
            >
              Sign out
            </Link>
          </div>
        </div>
      </MinimalTemplate>
    );
  }

  const segments = Array.isArray(params?.segments) ? params.segments : [];
  const rawToken =
    typeof segments[1] === "string"
      ? segments[1]
      : typeof searchParams?.token === "string"
        ? searchParams.token
        : "";
  const token = rawToken.trim();

  let invitedUser: {
    email: string;
    name?: string | null;
    role: "admin" | "editor";
  } | null = null;

  if (token) {
    const res = await payload.find({
      collection: "users",
      where: {
        and: [
          {
            resetPasswordToken: {
              equals: token,
            },
          },
          {
            resetPasswordExpiration: {
              greater_than: new Date().toISOString(),
            },
          },
        ],
      },
      limit: 1,
      overrideAccess: true,
    });

    const match = res.docs[0];
    if (match) {
      invitedUser = {
        email: match.email,
        name: match.name,
        role: match.role,
      };
    }
  }

  if (!invitedUser) {
    return (
      <MinimalTemplate className="ppf-accept-invite">
        <div className="ppf-accept-card">
          <p className="ppf-accept-card__eyebrow">Private Property Finance CMS</p>
          <h1 className="ppf-accept-card__title">
            Invitation link invalid or expired
          </h1>
          <p className="ppf-accept-card__body">
            This invitation link has expired, was already used, or is no longer
            valid. Please ask an administrator to resend your invitation.
          </p>
          <div className="ppf-accept-card__actions">
            <Link
              href="/admin/login"
              className="ppf-invite-btn ppf-invite-btn--secondary"
            >
              Back to Sign In
            </Link>
          </div>
        </div>
      </MinimalTemplate>
    );
  }

  return (
    <MinimalTemplate className="ppf-accept-invite">
      <div className="ppf-accept-card">
        <p className="ppf-accept-card__eyebrow">Private Property Finance CMS</p>
        <h1 className="ppf-accept-card__title">Set your password</h1>
        <p className="ppf-accept-card__body">
          {invitedUser.name ? `Welcome, ${invitedUser.name}. ` : ""}
          Complete your <strong>{invitedUser.role}</strong> account setup for{" "}
          <strong>{invitedUser.email}</strong>.
        </p>

        <AcceptInviteForm token={token} email={invitedUser.email} />
      </div>
    </MinimalTemplate>
  );
}
