import type {
  Access,
  CollectionConfig,
  FieldAccess,
  PayloadRequest,
} from "payload";
import { z } from "zod";
import {
  INVITE_EXPIRY_MS,
  buildAcceptInviteURL,
  buildInviteEmail,
  buildResetPasswordEmail,
  buildResetPasswordURL,
  generateSecureToken,
  getAdminBaseURL,
} from "../utils/invites.ts";

const isAdmin: Access = ({ req }) => req.user?.role === "admin";

const isAdminField: FieldAccess = ({ req }) => req.user?.role === "admin";

const isAdminOrSelf: Access = ({ req }) => {
  if (!req.user) return false;
  if (req.user.role === "admin") return true;
  return {
    id: {
      equals: req.user.id,
    },
  };
};

const isAdminNotSelf: Access = ({ req }) => {
  if (req.user?.role !== "admin") return false;
  return {
    id: {
      not_equals: req.user.id,
    },
  };
};

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Please enter a valid email address.").max(200),
  name: z.string().trim().max(120).optional(),
  role: z.enum(["admin", "editor"]).default("editor"),
});

const resendInviteSchema = z.object({
  userId: z.union([z.number().int().positive(), z.string().trim().min(1)]),
});

async function readRequestBody(req: PayloadRequest): Promise<unknown> {
  if (req.data !== undefined) {
    return req.data;
  }
  if (typeof req.json === "function") {
    try {
      return await req.json();
    } catch {
      return {};
    }
  }
  return {};
}

async function deliverInvitationEmail({
  req,
  recipientEmail,
  recipientName,
  role,
  inviteToken,
}: {
  req: PayloadRequest;
  recipientEmail: string;
  recipientName?: string | null;
  role: "admin" | "editor";
  inviteToken: string;
}): Promise<{
  inviteUrl: string;
  emailSent: boolean;
  emailNote?: string;
}> {
  const baseUrl = getAdminBaseURL(req);
  const inviteUrl = buildAcceptInviteURL(baseUrl, inviteToken);
  const inviterName =
    typeof req.user?.name === "string" && req.user.name.trim()
      ? req.user.name.trim()
      : typeof req.user?.email === "string"
        ? req.user.email
        : undefined;

  const { subject, html, text } = buildInviteEmail({
    recipientName: recipientName ?? undefined,
    inviterName,
    role,
    inviteUrl,
  });

  const hasResendKey = Boolean(process.env.RESEND_API_KEY?.trim());

  try {
    await req.payload.sendEmail({
      to: recipientEmail,
      subject,
      html,
      text,
    });

    if (!hasResendKey) {
      return {
        inviteUrl,
        emailSent: false,
        emailNote:
          "RESEND_API_KEY is not configured, so no email was delivered. Copy and share the invite link below.",
      };
    }

    return {
      inviteUrl,
      emailSent: true,
    };
  } catch (error) {
    req.payload.logger.error({
      err: error,
      msg: `Failed to send CMS invite email to ${recipientEmail}`,
    });

    return {
      inviteUrl,
      emailSent: false,
      emailNote:
        "The invitation was created, but the email could not be delivered. Copy and share the invite link below or try resending.",
    };
  }
}

export const Users: CollectionConfig = {
  slug: "users",
  auth: {
    forgotPassword: {
      generateEmailSubject: () =>
        "Reset your password | Private Property Finance CMS",
      generateEmailHTML: (args) => {
        const baseUrl = getAdminBaseURL(args?.req);
        const resetUrl = buildResetPasswordURL(baseUrl, args?.token ?? "");
        const recipientName =
          typeof args?.user?.name === "string" ? args.user.name : undefined;
        return buildResetPasswordEmail({ recipientName, resetUrl }).html;
      },
    },
  },
  admin: {
    useAsTitle: "email",
    group: "Admin",
    defaultColumns: ["email", "name", "role", "inviteStatus", "updatedAt"],
    hidden: ({ user }) => user?.role !== "admin",
    components: {
      beforeListTable: [
        "@/payload/components/InviteUserPanel#InviteUserPanel",
      ],
    },
  },
  access: {
    admin: ({ req }) => Boolean(req.user),
    create: isAdmin,
    read: isAdminOrSelf,
    update: isAdminOrSelf,
    delete: isAdminNotSelf,
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        if (operation === "create") {
          const { totalDocs } = await req.payload.count({
            collection: "users",
            req,
          });
          if (totalDocs === 0) {
            return {
              ...data,
              role: "admin",
              inviteStatus: "active",
            };
          }
        }
        return data;
      },
    ],
    afterOperation: [
      async ({ operation, req, result }) => {
        if (
          operation === "resetPassword" &&
          result &&
          typeof result === "object" &&
          "user" in result &&
          result.user &&
          typeof result.user === "object" &&
          "id" in result.user &&
          (typeof result.user.id === "number" ||
            typeof result.user.id === "string") &&
          "inviteStatus" in result.user &&
          result.user.inviteStatus === "pending"
        ) {
          const userId = result.user.id;
          const acceptedAt = new Date().toISOString();
          try {
            await req.payload.update({
              collection: "users",
              id: userId,
              data: {
                inviteStatus: "active",
                inviteAcceptedAt: acceptedAt,
              },
              overrideAccess: true,
            });
            const mutableUser = result.user as {
              inviteStatus?: string | null;
              inviteAcceptedAt?: string | null;
            };
            mutableUser.inviteStatus = "active";
            mutableUser.inviteAcceptedAt = acceptedAt;
          } catch (error) {
            req.payload.logger.error({
              err: error,
              msg: `Failed to mark invited user ${String(userId)} as active after password setup`,
            });
          }
        }
        return result;
      },
    ],
  },
  endpoints: [
    {
      path: "/invite",
      method: "post",
      handler: async (req) => {
        if (req.user?.role !== "admin") {
          return Response.json(
            { error: "Only administrators can invite CMS users." },
            { status: 403 },
          );
        }

        const rawBody = await readRequestBody(req);
        const parsed = inviteSchema.safeParse(rawBody);
        if (!parsed.success) {
          const firstIssue = parsed.error.issues[0];
          return Response.json(
            { error: firstIssue?.message || "Invalid invitation details." },
            { status: 400 },
          );
        }

        const { email, name, role } = parsed.data;

        const existing = await req.payload.find({
          collection: "users",
          where: {
            email: {
              equals: email,
            },
          },
          limit: 1,
          overrideAccess: true,
        });

        if (existing.docs.length > 0) {
          return Response.json(
            { error: "A user with this email already exists." },
            { status: 409 },
          );
        }

        const initialPassword = generateSecureToken(32);
        const inviteToken = generateSecureToken(32);
        const now = new Date();
        const expiresAt = new Date(
          now.getTime() + INVITE_EXPIRY_MS,
        ).toISOString();

        const created = await req.payload.create({
          collection: "users",
          data: {
            email,
            name: name || undefined,
            role,
            password: initialPassword,
            inviteStatus: "pending",
            invitedAt: now.toISOString(),
            invitedBy: req.user.id,
          },
          overrideAccess: true,
        });

        await req.payload.update({
          collection: "users",
          id: created.id,
          data: {
            resetPasswordToken: inviteToken,
            resetPasswordExpiration: expiresAt,
          },
          overrideAccess: true,
        });

        const delivery = await deliverInvitationEmail({
          req,
          recipientEmail: created.email,
          recipientName: created.name,
          role: created.role,
          inviteToken,
        });

        return Response.json(
          {
            user: {
              id: created.id,
              email: created.email,
              name: created.name ?? null,
              role: created.role,
              inviteStatus: "pending",
            },
            expiresAt,
            ...delivery,
          },
          { status: 201 },
        );
      },
    },
    {
      path: "/resend-invite",
      method: "post",
      handler: async (req) => {
        if (req.user?.role !== "admin") {
          return Response.json(
            { error: "Only administrators can resend invitations." },
            { status: 403 },
          );
        }

        const rawBody = await readRequestBody(req);
        const parsed = resendInviteSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: "A valid userId is required." },
            { status: 400 },
          );
        }

        let targetUser;
        try {
          targetUser = await req.payload.findByID({
            collection: "users",
            id: parsed.data.userId,
            overrideAccess: true,
          });
        } catch {
          targetUser = null;
        }

        if (!targetUser) {
          return Response.json(
            { error: "User not found." },
            { status: 404 },
          );
        }

        if (targetUser.inviteStatus !== "pending") {
          return Response.json(
            { error: "This user has already activated their account." },
            { status: 400 },
          );
        }

        const inviteToken = generateSecureToken(32);
        const now = new Date();
        const expiresAt = new Date(
          now.getTime() + INVITE_EXPIRY_MS,
        ).toISOString();

        const updated = await req.payload.update({
          collection: "users",
          id: targetUser.id,
          data: {
            resetPasswordToken: inviteToken,
            resetPasswordExpiration: expiresAt,
            invitedAt: now.toISOString(),
            invitedBy: req.user.id,
          },
          overrideAccess: true,
        });

        const delivery = await deliverInvitationEmail({
          req,
          recipientEmail: updated.email,
          recipientName: updated.name,
          role: updated.role,
          inviteToken,
        });

        return Response.json(
          {
            user: {
              id: updated.id,
              email: updated.email,
              name: updated.name ?? null,
              role: updated.role,
              inviteStatus: updated.inviteStatus ?? "pending",
            },
            expiresAt,
            ...delivery,
          },
          { status: 200 },
        );
      },
    },
  ],
  fields: [
    {
      name: "name",
      type: "text",
    },
    {
      name: "role",
      type: "select",
      required: true,
      defaultValue: "editor",
      options: [
        { label: "Admin", value: "admin" },
        { label: "Editor", value: "editor" },
      ],
      access: {
        create: isAdminField,
        update: isAdminField,
      },
    },
    {
      name: "inviteStatus",
      label: "Invite Status",
      type: "select",
      defaultValue: "active",
      options: [
        { label: "Active", value: "active" },
        { label: "Pending", value: "pending" },
      ],
      admin: {
        position: "sidebar",
        readOnly: true,
        description:
          "Pending until the invited user sets their password via their invite link.",
      },
      access: {
        create: () => false,
        update: () => false,
      },
    },
    {
      name: "invitedAt",
      label: "Invited At",
      type: "date",
      admin: {
        position: "sidebar",
        readOnly: true,
        date: {
          pickerAppearance: "dayAndTime",
        },
      },
      access: {
        read: isAdminField,
        create: () => false,
        update: () => false,
      },
    },
    {
      name: "invitedBy",
      label: "Invited By",
      type: "relationship",
      relationTo: "users",
      admin: {
        position: "sidebar",
        readOnly: true,
      },
      access: {
        read: isAdminField,
        create: () => false,
        update: () => false,
      },
    },
    {
      name: "inviteAcceptedAt",
      label: "Invite Accepted At",
      type: "date",
      admin: {
        position: "sidebar",
        readOnly: true,
        date: {
          pickerAppearance: "dayAndTime",
        },
      },
      access: {
        read: isAdminField,
        create: () => false,
        update: () => false,
      },
    },
    {
      name: "resendInvite",
      type: "ui",
      admin: {
        position: "sidebar",
        components: {
          Field: "@/payload/components/ResendInviteField#ResendInviteField",
        },
      },
    },
  ],
};
