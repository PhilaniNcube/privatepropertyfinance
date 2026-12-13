"use client";

import { useMemo, useState } from "react";
import {
  ARTICLE_CATEGORY_LABELS,
  type BlogArticleCategory,
  type BlogArticleSummary,
} from "@/lib/content/blog";
import { BlogArticleCard } from "./blog-article-card";

type FilterValue = "all" | BlogArticleCategory;

const CATEGORY_ORDER = Object.keys(
  ARTICLE_CATEGORY_LABELS,
) as BlogArticleCategory[];

export function BlogArticleGrid({
  articles,
}: {
  articles: BlogArticleSummary[];
}) {
  const [activeCategory, setActiveCategory] = useState<FilterValue>("all");

  const categories = useMemo(() => {
    const counts = new Map<BlogArticleCategory, number>();
    for (const article of articles) {
      counts.set(article.category, (counts.get(article.category) ?? 0) + 1);
    }
    return CATEGORY_ORDER.filter((category) => counts.has(category)).map(
      (category) => ({
        value: category,
        label: ARTICLE_CATEGORY_LABELS[category],
        count: counts.get(category) ?? 0,
      }),
    );
  }, [articles]);

  const filtered = useMemo(() => {
    if (activeCategory === "all") return articles;
    return articles.filter((article) => article.category === activeCategory);
  }, [articles, activeCategory]);

  const showLeadCard = activeCategory === "all" && filtered.length >= 3;
  const leadArticle = showLeadCard ? filtered[0] : null;
  const gridArticles = showLeadCard ? filtered.slice(1) : filtered;

  return (
    <div>
      {categories.length >= 2 ? (
        <div
          role="group"
          aria-label="Filter articles by topic"
          className="mb-8 flex flex-wrap items-center gap-2.5"
        >
          <button
            type="button"
            aria-pressed={activeCategory === "all"}
            onClick={() => setActiveCategory("all")}
            className={`min-h-10 rounded-[3px] border px-4 py-2 font-sans text-[length:var(--text-sm)] font-semibold tabular-nums transition-colors duration-180 active:scale-[0.98] ${
              activeCategory === "all"
                ? "border-ppf-green bg-ppf-green text-cream"
                : "border-line bg-white text-ppf-green hover:border-ppf-green"
            }`}
          >
            All ({articles.length})
          </button>
          {categories.map((category) => {
            const isActive = activeCategory === category.value;
            return (
              <button
                key={category.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveCategory(category.value)}
                className={`min-h-10 rounded-[3px] border px-4 py-2 font-sans text-[length:var(--text-sm)] font-semibold tabular-nums transition-colors duration-180 active:scale-[0.98] ${
                  isActive
                    ? "border-ppf-green bg-ppf-green text-cream"
                    : "border-line bg-white text-ppf-green hover:border-ppf-green"
                }`}
              >
                {category.label} ({category.count})
              </button>
            );
          })}
        </div>
      ) : null}

      {leadArticle ? (
        <div className="mb-8">
          <BlogArticleCard article={leadArticle} featured />
        </div>
      ) : null}

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {gridArticles.map((article) => (
          <BlogArticleCard key={article.id} article={article} />
        ))}
      </div>
    </div>
  );
}
