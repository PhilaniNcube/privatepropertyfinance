import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import {
  formatPublishedDate,
  type BlogArticleSummary,
} from "@/lib/content/blog";

type BlogArticleCardProps = {
  article: BlogArticleSummary;
  featured?: boolean;
};

export function BlogArticleCard({
  article,
  featured = false,
}: BlogArticleCardProps) {
  const formattedDate = formatPublishedDate(article.publishedAt);

  return (
    <article
      className={`group relative flex h-full flex-col border border-line bg-white transition-colors duration-180 hover:border-ppf-mid/60 has-[a:focus-visible]:outline has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ppf-mid ${
        featured ? "lg:grid lg:grid-cols-12" : ""
      }`}
    >
      {article.featuredImage ? (
        <div
          className={`relative w-full overflow-clip bg-cream-dark ${
            featured
              ? "aspect-[16/10] lg:col-span-5 lg:aspect-auto lg:min-h-full"
              : "aspect-[16/10]"
          }`}
        >
          <Image
            src={article.featuredImage.src}
            alt={article.featuredImage.alt}
            fill
            sizes={
              featured
                ? "(max-width: 1024px) 100vw, 45vw"
                : "(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            }
            className="object-cover motion-safe:transition-transform motion-safe:duration-180 motion-safe:ease-out-expo motion-safe:group-hover:scale-[1.02]"
          />
        </div>
      ) : null}

      <div
        className={`flex flex-1 flex-col p-6 sm:p-7 ${
          featured
            ? article.featuredImage
              ? "lg:col-span-7 lg:p-9"
              : "lg:col-span-12 lg:p-9"
            : ""
        }`}
      >
        <h2
          className={`text-balance font-serif font-semibold leading-snug text-ppf-green ${
            featured
              ? "text-[clamp(1.35rem,2.2vw,1.85rem)] leading-[1.15] tracking-[-0.015em]"
              : "text-[length:var(--text-body)]"
          }`}
        >
          <Link
            href={`/blog/${article.slug}`}
            className="after:absolute after:inset-0 hover:text-ppf-ink focus-visible:outline-2 focus-visible:outline-transparent"
          >
            {article.title}
          </Link>
        </h2>

        <p className="mt-2 font-sans text-[length:var(--text-sm)] tabular-nums text-ink/70">
          <span>{article.categoryLabel}</span>
          {formattedDate ? (
            <>
              {", "}
              <time dateTime={article.publishedAt ?? undefined}>
                {formattedDate}
              </time>
            </>
          ) : null}
          {article.readTimeMinutes ? (
            <>
              {", "}
              <span>{article.readTimeMinutes} min read</span>
            </>
          ) : null}
        </p>

        <p className="mt-3 line-clamp-3 body-copy">{article.excerpt}</p>

        <div className="mt-auto pt-6">
          <span className="inline-flex items-center gap-1.5 font-sans text-[length:var(--text-sm)] font-semibold text-ppf-green underline decoration-ppf-mid/50 underline-offset-4 transition-colors duration-180 group-hover:text-ppf-ink">
            Read article
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </article>
  );
}
