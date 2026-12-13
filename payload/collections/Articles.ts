import type { CollectionConfig } from "payload";
import { SERVICE_OPTIONS } from "./Projects.ts";
import { safeRevalidatePaths } from "../utils/revalidate.ts";
import { slugify } from "../utils/slugify.ts";

export const ARTICLE_CATEGORY_OPTIONS = [
  { label: "Commercial Mortgages", value: "commercial-mortgages" },
  { label: "Bridging Loans", value: "bridging-loans" },
  { label: "Development Finance", value: "development-finance" },
  {
    label: "Foreign National Buy-to-Let",
    value: "foreign-national-buy-to-let",
  },
  { label: "Market Insights", value: "market-insights" },
  { label: "Guides", value: "guides" },
] as const;

export const Articles: CollectionConfig = {
  slug: "articles",
  labels: {
    singular: "Blog Article",
    plural: "Blog Articles",
  },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "category", "publishedAt", "_status"],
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
    beforeChange: [
      ({ data, originalDoc }) => {
        if (
          data?._status === "published" &&
          !data.publishedAt &&
          !originalDoc?.publishedAt
        ) {
          return {
            ...data,
            publishedAt: new Date().toISOString(),
          };
        }
        return data;
      },
    ],
    afterChange: [
      async ({ doc }) => {
        await safeRevalidatePaths(
          [
            "/blog",
            "/sitemap.xml",
            doc?.slug ? `/blog/${doc.slug}` : "",
          ].filter(Boolean),
        );
      },
    ],
    afterDelete: [
      async ({ doc }) => {
        await safeRevalidatePaths(
          [
            "/blog",
            "/sitemap.xml",
            doc?.slug ? `/blog/${doc.slug}` : "",
          ].filter(Boolean),
        );
      },
    ],
  },
  fields: [
    {
      name: "title",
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
          "URL-safe identifier (auto-generated from title if left blank).",
      },
      hooks: {
        beforeValidate: [
          ({ data, value }) => {
            if (typeof value === "string" && value.trim()) {
              return slugify(value);
            }
            if (typeof data?.title === "string" && data.title.trim()) {
              return slugify(data.title);
            }
            return value;
          },
        ],
      },
    },
    {
      name: "excerpt",
      type: "textarea",
      required: true,
    },
    {
      name: "category",
      type: "select",
      required: true,
      options: [...ARTICLE_CATEGORY_OPTIONS],
    },
    {
      name: "featuredImage",
      type: "upload",
      relationTo: "media",
    },
    {
      name: "content",
      type: "richText",
      required: true,
    },
    {
      name: "author",
      type: "text",
      defaultValue: "Private Property Finance Team",
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "publishedAt",
      type: "date",
      admin: {
        position: "sidebar",
        date: {
          pickerAppearance: "dayAndTime",
        },
      },
    },
    {
      name: "readTimeMinutes",
      type: "number",
      min: 1,
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "relatedServiceSlug",
      type: "select",
      options: [...SERVICE_OPTIONS],
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "seo",
      type: "group",
      fields: [
        {
          name: "metaTitle",
          type: "text",
        },
        {
          name: "metaDescription",
          type: "textarea",
        },
      ],
    },
  ],
};
