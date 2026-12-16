import type { CollectionConfig } from "payload";

export const LEAD_FINANCE_LINE_OPTIONS = [
  { label: "Commercial Mortgages", value: "commercial-mortgages" },
  { label: "Bridging Loans", value: "bridging-loans" },
  { label: "Development Finance", value: "development-finance" },
  {
    label: "Foreign National Buy-to-Let",
    value: "foreign-national-buy-to-let-mortgages",
  },
] as const;

export const LEAD_STATUS_OPTIONS = [
  { label: "New", value: "new" },
  { label: "Reviewing", value: "reviewing" },
  { label: "Contacted", value: "contacted" },
  { label: "Qualified", value: "qualified" },
  { label: "Won", value: "won" },
  { label: "Lost", value: "lost" },
  { label: "Suppressed (do not contact)", value: "suppressed" },
] as const;

export const LEAD_PRIORITY_OPTIONS = [
  { label: "Hot", value: "hot" },
  { label: "Warm", value: "warm" },
  { label: "Nurture", value: "cold" },
] as const;

export const Leads: CollectionConfig = {
  slug: "leads",
  labels: {
    singular: "Lead",
    plural: "Leads",
  },
  admin: {
    useAsTitle: "companyName",
    defaultColumns: [
      "companyName",
      "financeLine",
      "score",
      "priority",
      "status",
      "source",
      "updatedAt",
    ],
    group: "Leads",
    description:
      "Companies House lead intelligence pipeline. Internal B2B use only — honour suppressed/opted-out records.",
  },
  timestamps: true,
  access: {
    read: ({ req }) => Boolean(req.user),
    create: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
    delete: ({ req }) => Boolean(req.user),
  },
  fields: [
    {
      name: "companyNumber",
      type: "text",
      required: true,
      unique: true,
      index: true,
    },
    {
      name: "companyName",
      type: "text",
      required: true,
      index: true,
    },
    {
      type: "row",
      fields: [
        {
          name: "financeLine",
          type: "select",
          required: true,
          options: [...LEAD_FINANCE_LINE_OPTIONS],
        },
        {
          name: "status",
          type: "select",
          required: true,
          defaultValue: "new",
          options: [...LEAD_STATUS_OPTIONS],
        },
        {
          name: "priority",
          type: "select",
          required: true,
          defaultValue: "cold",
          options: [...LEAD_PRIORITY_OPTIONS],
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "score",
          type: "number",
          required: true,
          defaultValue: 0,
          min: 0,
          max: 100,
        },
        {
          name: "source",
          type: "select",
          required: true,
          defaultValue: "demo",
          options: [
            { label: "Demo sample", value: "demo" },
            { label: "Companies House", value: "companies-house" },
          ],
        },
        {
          name: "companyType",
          type: "text",
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "companyStatus",
          type: "text",
        },
        {
          name: "incorporatedAt",
          type: "date",
          admin: {
            date: { pickerAppearance: "dayOnly" },
          },
        },
        {
          name: "accountsCategory",
          type: "text",
        },
      ],
    },
    {
      name: "registeredOffice",
      type: "text",
    },
    {
      name: "registeredOfficeKey",
      type: "text",
      index: true,
      admin: {
        description:
          "Normalised registered office key used to flag formation-agent address noise.",
      },
    },
    {
      name: "sicCodes",
      type: "json",
    },
    {
      type: "row",
      fields: [
        {
          name: "nonUkResidency",
          type: "checkbox",
          defaultValue: false,
        },
        {
          name: "serialDeveloper",
          type: "checkbox",
          defaultValue: false,
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "chargeMaturityDate",
          type: "date",
          admin: {
            date: { pickerAppearance: "dayOnly" },
            description: "Estimated end of the short-term charge term.",
          },
        },
        {
          name: "exitWindowDate",
          type: "date",
          admin: {
            date: { pickerAppearance: "dayOnly" },
            description: "When the refinance/exit outreach window opens.",
          },
        },
        {
          name: "exitLenderName",
          type: "text",
        },
      ],
    },
    {
      name: "lenderMatches",
      type: "json",
    },
    {
      name: "signals",
      type: "json",
    },
    {
      name: "scoreBreakdown",
      type: "json",
    },
    {
      name: "officers",
      type: "json",
    },
    {
      name: "pscs",
      type: "json",
    },
    {
      name: "charges",
      type: "json",
    },
    {
      name: "sourceQuery",
      type: "json",
    },
    {
      name: "outreachBrief",
      type: "textarea",
    },
    {
      name: "notes",
      type: "textarea",
    },
    {
      name: "activities",
      type: "json",
    },
    {
      name: "lastContactedAt",
      type: "date",
      admin: {
        date: { pickerAppearance: "dayAndTime" },
      },
    },
  ],
};
