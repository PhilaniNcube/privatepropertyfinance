export type BlogArticleCategory =
  | "commercial-mortgages"
  | "bridging-loans"
  | "development-finance"
  | "foreign-national-buy-to-let"
  | "market-insights"
  | "guides";

export const ARTICLE_CATEGORY_LABELS: Record<BlogArticleCategory, string> = {
  "commercial-mortgages": "Commercial Mortgages",
  "bridging-loans": "Bridging Loans",
  "development-finance": "Development Finance",
  "foreign-national-buy-to-let": "Foreign National Buy-to-Let",
  "market-insights": "Market Insights",
  guides: "Guides",
};

export type BlogArticleSummary = {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  category: BlogArticleCategory;
  categoryLabel: string;
  featuredImage: {
    src: string;
    alt: string;
    width?: number | null;
    height?: number | null;
  } | null;
  author: string;
  publishedAt: string | null;
  updatedAt: string | null;
  readTimeMinutes: number | null;
  relatedServiceSlug:
    | "commercial-mortgages"
    | "bridging-loans"
    | "development-finance"
    | "foreign-national-buy-to-let-mortgages"
    | null;
  seo: {
    metaTitle: string | null;
    metaDescription: string | null;
  };
};

export function formatPublishedDate(dateValue: string | null): string | null {
  if (!dateValue) return null;
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parsed);
}
