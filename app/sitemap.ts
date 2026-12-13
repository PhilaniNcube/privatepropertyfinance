import type { MetadataRoute } from "next";
import { SITE } from "@/lib/content/site";
import { getArticles } from "@/lib/payload/queries";
import { buildLanguageAlternates } from "@/lib/seo";

const lastModified = new Date("2026-11-14");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: { path: string; priority: number; changeFrequency: "yearly" | "monthly" | "weekly" }[] = [
    { path: "/", priority: 1, changeFrequency: "monthly" },
    { path: "/services", priority: 0.9, changeFrequency: "monthly" },
    { path: "/commercial-mortgages", priority: 0.9, changeFrequency: "monthly" },
    { path: "/bridging-loans", priority: 0.9, changeFrequency: "monthly" },
    { path: "/development-finance", priority: 0.9, changeFrequency: "monthly" },
    {
      path: "/foreign-national-buy-to-let-mortgages",
      priority: 0.95,
      changeFrequency: "monthly",
    },
    { path: "/case-studies", priority: 0.8, changeFrequency: "monthly" },
    { path: "/blog", priority: 0.8, changeFrequency: "weekly" },
    { path: "/about-us", priority: 0.7, changeFrequency: "monthly" },
    { path: "/team", priority: 0.7, changeFrequency: "monthly" },
    { path: "/contact-us", priority: 0.8, changeFrequency: "monthly" },
    { path: "/privacy-policy", priority: 0.3, changeFrequency: "yearly" },
    { path: "/cookie-policy", priority: 0.3, changeFrequency: "yearly" },
    { path: "/complaints", priority: 0.3, changeFrequency: "yearly" },
  ];

  const articles = await getArticles();

  const staticEntries: MetadataRoute.Sitemap = pages.map((page) => ({
    url: `${SITE.url}${page.path === "/" ? "" : page.path}`,
    lastModified,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
    alternates: {
      languages: buildLanguageAlternates(page.path),
    },
  }));

  const articleEntries: MetadataRoute.Sitemap = articles.map((article) => {
    const path = `/blog/${article.slug}`;
    const rawDate = article.updatedAt || article.publishedAt;
    const parsedDate = rawDate ? new Date(rawDate) : lastModified;
    return {
      url: `${SITE.url}${path}`,
      lastModified: Number.isNaN(parsedDate.getTime())
        ? lastModified
        : parsedDate,
      changeFrequency: "monthly",
      priority: 0.7,
      alternates: {
        languages: buildLanguageAlternates(path),
      },
    };
  });

  return [...staticEntries, ...articleEntries];
}
