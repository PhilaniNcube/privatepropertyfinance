import type { GlobalConfig } from "payload";

export const LeadSettings: GlobalConfig = {
  slug: "lead-settings",
  label: "Lead Finder Settings",
  admin: {
    group: "Leads",
    description:
      "Watchlist lenders and short-term charge assumptions used to score bridging and refinance signals.",
  },
  access: {
    read: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
  },
  fields: [
    {
      name: "bridgingLenders",
      type: "array",
      labels: {
        singular: "Lender",
        plural: "Watchlist lenders",
      },
      admin: {
        description:
          "Matched case-insensitively against the persons entitled on company charges.",
      },
      fields: [
        {
          name: "name",
          type: "text",
          required: true,
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "bridgeTermMonths",
          type: "number",
          defaultValue: 12,
          min: 1,
          max: 60,
          admin: {
            description:
              "Typical bridge term in months, used to estimate the exit/maturity date.",
          },
        },
        {
          name: "followUpLeadMonths",
          type: "number",
          defaultValue: 3,
          min: 0,
          max: 24,
          admin: {
            description:
              "How many months before estimated maturity the follow-up window opens.",
          },
        },
      ],
    },
  ],
};
