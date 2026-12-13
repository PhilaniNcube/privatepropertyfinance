import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { RichText } from "@payloadcms/richtext-lexical/react";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { Container, Section } from "@/components/site/section";
import { CtaBand } from "@/components/site/cta-band";
import { JsonLd } from "@/components/seo/json-ld";
import { SERVICES } from "@/lib/content/services";
import { SITE } from "@/lib/content/site";
import { getArticleBySlug } from "@/lib/payload/queries";
import { breadcrumbSchema } from "@/lib/schema";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 60;

type Props = {
  params: Promise<{ slug: string }>;
};

function formatPublishedDate(dateValue: string | null): string | null {
  if (!dateValue) return null;
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parsed);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);

  if (!article) {
    return {
      title: "Article not found | Private Property Finance",
      robots: { index: false, follow: false },
    };
  }

  return pageMetadata({
    title:
      article.seo.metaTitle || `${article.title} | Private Property Finance`,
    description: article.seo.metaDescription || article.excerpt,
    path: `/blog/${article.slug}`,
  });
}

export default async function BlogArticlePage({ params }: Props) {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);

  if (!article) {
    notFound();
  }

  const formattedDate = formatPublishedDate(article.publishedAt);
  const relatedService = article.relatedServiceSlug
    ? SERVICES.find((service) => service.slug === article.relatedServiceSlug)
    : undefined;

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.seo.metaDescription || article.excerpt,
    url: `${SITE.url}/blog/${article.slug}`,
    ...(article.publishedAt ? { datePublished: article.publishedAt } : {}),
    ...(article.featuredImage
      ? {
          image: article.featuredImage.src.startsWith("http")
            ? article.featuredImage.src
            : `${SITE.url}${article.featuredImage.src}`,
        }
      : {}),
    author: {
      "@type": "Organization",
      name: article.author || SITE.name,
    },
    publisher: { "@id": `${SITE.url}/#organisation` },
    mainEntityOfPage: `${SITE.url}/blog/${article.slug}`,
  };

  return (
    <>
      <section className="border-b border-line bg-cream pb-12 pt-28 sm:pb-16 sm:pt-32 lg:pb-20 lg:pt-36">
        <Container>
          <Breadcrumbs
            items={[
              { name: "Blog", href: "/blog" },
              { name: article.title },
            ]}
          />

          <div className="mt-6 max-w-3xl">
            <h1 className="font-serif text-[clamp(2.35rem,4.8vw,4.15rem)] leading-[1.03] tracking-[-0.03em] text-ppf-green">
              {article.title}
            </h1>
            <p className="mt-5 body-copy">{article.excerpt}</p>

            <div className="mt-6 flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-line pt-4 font-sans text-[length:var(--text-sm)] font-medium tabular-nums text-ink/70">
              <span>{article.categoryLabel}</span>
              <span>, {article.author}</span>
              {formattedDate ? (
                <>
                  {", "}
                  <time dateTime={article.publishedAt ?? undefined}>
                    {formattedDate}
                  </time>
                </>
              ) : null}
              {article.readTimeMinutes ? (
                <span>, {article.readTimeMinutes} min read</span>
              ) : null}
            </div>
          </div>

          {article.featuredImage ? (
            <div className="mt-10 aspect-[16/9] w-full overflow-clip bg-cream-dark sm:aspect-[21/9]">
              <Image
                src={article.featuredImage.src}
                alt={article.featuredImage.alt}
                width={article.featuredImage.width ?? 1600}
                height={article.featuredImage.height ?? 900}
                priority
                sizes="(max-width: 1380px) 100vw, 1380px"
                className="h-full w-full object-cover"
              />
            </div>
          ) : null}
        </Container>
      </section>

      <Section tone="white">
        <Container>
          <div className="mx-auto max-w-3xl">
            <div
              className={[
                "max-w-[65ch] text-[length:var(--text-body)] leading-[1.68] text-ink/85",
                "[&_h2]:mt-10 [&_h2]:mb-4 [&_h2]:font-serif [&_h2]:text-[length:var(--text-heading)] [&_h2]:leading-[1.12] [&_h2]:tracking-[-0.02em] [&_h2]:text-ppf-green",
                "[&_h3]:mt-8 [&_h3]:mb-3 [&_h3]:font-serif [&_h3]:text-[length:var(--text-body)] [&_h3]:font-semibold [&_h3]:leading-snug [&_h3]:text-ppf-green",
                "[&_h4]:mt-6 [&_h4]:mb-2 [&_h4]:font-serif [&_h4]:text-[length:var(--text-body)] [&_h4]:font-semibold [&_h4]:text-ppf-green",
                "[&_p]:mb-5",
                "[&_ul]:mb-5 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6",
                "[&_ol]:mb-5 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6",
                "[&_blockquote]:my-6 [&_blockquote]:border-l-2 [&_blockquote]:border-ppf-mid [&_blockquote]:pl-5 [&_blockquote]:font-serif [&_blockquote]:text-[length:var(--text-body)] [&_blockquote]:leading-[1.68] [&_blockquote]:text-ppf-green",
                "[&_a]:font-semibold [&_a]:text-ppf-green [&_a]:underline [&_a]:decoration-ppf-mid/60 [&_a]:underline-offset-4 hover:[&_a]:text-ppf-ink",
                "[&_hr]:my-8 [&_hr]:border-line",
              ].join(" ")}
            >
              <RichText data={article.content} />
            </div>

            {relatedService ? (
              <div className="mt-12 border border-line bg-cream p-6 sm:p-8">
                <h2 className="font-serif text-[length:var(--text-body)] font-semibold text-ppf-green">
                  {relatedService.name}
                </h2>
                <p className="mt-2 body-copy">
                  {relatedService.card.body}
                </p>
                <Link
                  href={`/${relatedService.slug}`}
                  className="mt-4 inline-flex items-center gap-1.5 font-sans text-[length:var(--text-sm)] font-semibold text-ppf-green underline decoration-ppf-mid/50 underline-offset-4 transition-colors duration-180 hover:text-ppf-ink"
                >
                  Explore {relatedService.navLabel.toLowerCase()}
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            ) : null}

            <div className="mt-10 border-t border-line pt-6">
              <Link
                href="/blog"
                className="inline-flex items-center gap-2 font-sans text-[length:var(--text-sm)] font-semibold text-ppf-green transition-colors duration-180 hover:text-ppf-ink"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to all articles
              </Link>
            </div>
          </div>
        </Container>
      </Section>

      <CtaBand />
      <JsonLd data={articleJsonLd} />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Blog", path: "/blog" },
          { name: article.title, path: `/blog/${article.slug}` },
        ])}
      />
    </>
  );
}
