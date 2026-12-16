import path from "path";
import { fileURLToPath } from "url";
import { buildConfig } from "payload";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import { resendAdapter } from "@payloadcms/email-resend";
import { lexicalEditor } from "@payloadcms/richtext-lexical";
import { s3Storage } from "@payloadcms/storage-s3";
import sharp from "sharp";
import { Users } from "./payload/collections/Users.ts";
import { Media } from "./payload/collections/Media.ts";
import { Projects } from "./payload/collections/Projects.ts";
import { Articles } from "./payload/collections/Articles.ts";
import { Leads } from "./payload/collections/Leads.ts";
import { LeadSettings } from "./payload/globals/LeadSettings.ts";

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

const r2Bucket = process.env.R2_BUCKET || "";
const r2Endpoint =
  process.env.R2_ENDPOINT ||
  (process.env.R2_ACCOUNT_ID
    ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
    : "");
const r2AccessKeyId = process.env.R2_ACCESS_KEY_ID || "";
const r2SecretAccessKey = process.env.R2_SECRET_ACCESS_KEY || "";
const r2PublicUrl = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
const r2Enabled = Boolean(
  r2Bucket && r2Endpoint && r2AccessKeyId && r2SecretAccessKey,
);

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    components: {
      views: {
        acceptInvite: {
          Component: "@/payload/components/AcceptInviteView#AcceptInviteView",
          path: "/accept-invite",
        },
      },
    },
  },
  collections: [Users, Media, Projects, Articles, Leads],
  globals: [LeadSettings],
  editor: lexicalEditor(),
  email: process.env.RESEND_API_KEY
    ? resendAdapter({
        defaultFromAddress:
          process.env.RESEND_FROM_EMAIL || "info@privatepropertyfinance.com",
        defaultFromName:
          process.env.RESEND_FROM_NAME || "Private Property Finance",
        apiKey: process.env.RESEND_API_KEY,
      })
    : undefined,
  plugins: [
    s3Storage({
      enabled: r2Enabled,
      alwaysInsertFields: true,
      collections: {
        media: {
          prefix: "media",
          ...(r2PublicUrl
            ? {
                disablePayloadAccessControl: true,
                generateFileURL: ({ filename: fileName, prefix }) => {
                  const pathPrefix = prefix ? `${prefix}/` : "";
                  return `${r2PublicUrl}/${pathPrefix}${fileName}`;
                },
              }
            : {}),
        },
      },
      bucket: r2Bucket,
      config: {
        region: "auto",
        endpoint: r2Endpoint,
        forcePathStyle: true,
        credentials: {
          accessKeyId: r2AccessKeyId,
          secretAccessKey: r2SecretAccessKey,
        },
      },
    }),
  ],
  secret: process.env.PAYLOAD_SECRET || "",
  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },
  db: sqliteAdapter({
    client: {
      url:
        process.env.TURSO_DATABASE_URL ||
        process.env.DATABASE_URL ||
        "file:./local.db",
      authToken:
        process.env.TURSO_AUTH_TOKEN || process.env.DATABASE_AUTH_TOKEN,
    },
    migrationDir: path.resolve(dirname, "payload/migrations"),
  }),
  sharp,
});
