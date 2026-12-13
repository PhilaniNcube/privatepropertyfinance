import type { CollectionConfig } from "payload";
import { safeRevalidatePaths } from "../utils/revalidate.ts";
import { slugify } from "../utils/slugify.ts";

export const SERVICE_OPTIONS = [
  { label: "Commercial Mortgages", value: "commercial-mortgages" },
  { label: "Bridging Loans", value: "bridging-loans" },
  { label: "Development Finance", value: "development-finance" },
  {
    label: "Foreign National Buy-to-Let Mortgages",
    value: "foreign-national-buy-to-let-mortgages",
  },
] as const;

export const SERVICE_DEFAULT_LABELS: Record<string, string> = {
  "commercial-mortgages": "Explore commercial mortgages",
  "bridging-loans": "Explore bridging loans",
  "development-finance": "Explore development finance",
  "foreign-national-buy-to-let-mortgages":
    "Explore foreign national buy-to-let",
};

const PROJECT_REVALIDATE_PATHS = [
  "/",
  "/case-studies",
  "/commercial-mortgages",
  "/bridging-loans",
  "/development-finance",
  "/foreign-national-buy-to-let-mortgages",
];

export const Projects: CollectionConfig = {
  slug: "projects",
  labels: {
    singular: "Project",
    plural: "Projects",
  },
  admin: {
    useAsTitle: "headline",
    defaultColumns: ["headline", "amount", "loanType", "featured", "_status"],
    group: "Content",
  },
  versions: {
    drafts: true,
  },
  timestamps: true,
  access: {
    read: ({ req }) =>
      req.user ? true : { _status: { equals: "published" } },
    create: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
    delete: ({ req }) => Boolean(req.user),
  },
  hooks: {
    afterChange: [
      async () => {
        await safeRevalidatePaths(PROJECT_REVALIDATE_PATHS);
      },
    ],
    afterDelete: [
      async () => {
        await safeRevalidatePaths(PROJECT_REVALIDATE_PATHS);
      },
    ],
  },
  fields: [
    {
      name: "headline",
      type: "text",
      required: true,
    },
    {
      name: "slug",
      type: "text",
      required: true,
      unique: true,
      index: true,
      admin: {
        position: "sidebar",
        description:
          "URL-safe identifier (auto-generated from headline if left blank).",
      },
      hooks: {
        beforeValidate: [
          ({ data, value }) => {
            if (typeof value === "string" && value.trim()) {
              return slugify(value);
            }
            if (typeof data?.headline === "string" && data.headline.trim()) {
              return slugify(data.headline);
            }
            return value;
          },
        ],
      },
    },
    {
      name: "featured",
      type: "checkbox",
      defaultValue: false,
      admin: {
        position: "sidebar",
        description: "Show as the featured transaction on the homepage.",
      },
    },
    {
      name: "sortOrder",
      type: "number",
      defaultValue: 0,
      admin: {
        position: "sidebar",
        description: "Ascending display order across the site.",
      },
    },
    {
      type: "row",
      fields: [
        {
          name: "amount",
          type: "text",
          required: true,
          admin: {
            placeholder: "e.g. £680,000",
          },
        },
        {
          name: "ltv",
          type: "text",
          required: true,
          admin: {
            placeholder: "e.g. 75% LTV",
          },
        },
        {
          name: "term",
          type: "text",
          admin: {
            placeholder: "Optional term or structure summary",
          },
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "loanType",
          type: "text",
          required: true,
          admin: {
            placeholder: "e.g. Commercial mortgage",
          },
        },
        {
          name: "location",
          type: "text",
          required: true,
          admin: {
            placeholder: "e.g. London or UK investment",
          },
        },
        {
          name: "borrower",
          type: "text",
          required: true,
          admin: {
            placeholder: "e.g. Property investor",
          },
        },
      ],
    },
    {
      name: "challenge",
      type: "textarea",
      required: true,
    },
    {
      name: "outcome",
      type: "textarea",
      required: true,
    },
    {
      name: "image",
      type: "group",
      fields: [
        {
          name: "media",
          type: "upload",
          relationTo: "media",
        },
        {
          name: "fallbackSrc",
          type: "text",
          admin: {
            description:
              "Static image path (e.g. /images/transactions/...) used when no Media upload is attached.",
          },
        },
        {
          name: "alt",
          type: "text",
          required: true,
        },
        {
          name: "illustrative",
          type: "checkbox",
          defaultValue: true,
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "serviceSlug",
          type: "select",
          required: true,
          options: [...SERVICE_OPTIONS],
        },
        {
          name: "serviceLabel",
          type: "text",
          required: true,
          admin: {
            description:
              "Link label shown on the card (auto-filled from service if left blank).",
          },
          hooks: {
            beforeValidate: [
              ({ data, value }) => {
                if (typeof value === "string" && value.trim()) {
                  return value.trim();
                }
                const slug =
                  typeof data?.serviceSlug === "string" ? data.serviceSlug : "";
                return SERVICE_DEFAULT_LABELS[slug] ?? value;
              },
            ],
          },
        },
      ],
    },
  ],
};
