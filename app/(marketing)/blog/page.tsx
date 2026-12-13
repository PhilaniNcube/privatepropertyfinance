import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { PageHero } from "@/components/site/page-hero";
import { Container, Section, SectionHeading } from "@/components/site/section";
import { CtaBand } from "@/components/site/cta-band";
import { JsonLd } from "@/components/seo/json-ld";
import { getArticles } from "@/lib/payload/queries";
import { breadcrumbSchema } from "@/lib/schema";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 60;

export const metadata: Metadata = pageMetadata({
  title: "Insights & Articles | Private Property Finance",
  description:
    "Practical guides, lender appetite notes and market insights on UK commercial mortgages, bridging loans, development finance and foreign national buy-to-let.",
  path: "/blog",
});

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

export default async function BlogIndexPage() {
  const articles = await getArticles();

  return (
    <>
      <PageHero
        title="Insights & articles"
        intro="Practical guides, lender appetite notes and commentary across commercial mortgages, bridging loans, development finance and overseas property investment."
        crumbs={[{ name: "Blog" }]}
        actions={
          <Link href="/contact-us#enquiry-form" className="btn-primary">
            Discuss your finance requirements
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        }
      />

      <Section tone="cream">
        <Container>
          {articles.length === 0 ? (
            <div className="border border-line bg-white p-8 sm:p-12">
              <SectionHeading
                title="Articles coming soon"
                intro="We are preparing our first guides and deal notes. In the meantime, explore our recent completed transactions or speak with us directly about a live requirement."
              />
              <div className="mt-8 flex flex-wrap items-center gap-6">
                <Link href="/case-studies" className="btn-primary">
                  View completed transactions
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link href="/services" className="link-arrow">
                  Explore our services
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {articles.map((article) => {
                const formattedDate = formatPublishedDate(article.publishedAt);
                return (
                  <article
                    key={article.id}
                    className="group flex h-full flex-col border border-line bg-white"
                  >
                    {article.featuredImage ? (
                      <Link
                        href={`/blog/${article.slug}`}
                        className="relative aspect-[16/10] w-full overflow-clip bg-cream-dark"
                      >
                        <Image
                          src={article.featuredImage.src}
                          alt={article.featuredImage.alt}
                          fill
                          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                          className="object-cover transition-transform duration-180 ease-out-expo group-hover:scale-[1.02]"
                        />
                      </Link>
                    ) : null}

                    <div className="flex flex-1 flex-col p-6 sm:p-7">
                      <h2 className="text-balance font-serif text-[length:var(--text-body)] font-semibold leading-snug text-ppf-green">
                        <Link
                          href={`/blog/${article.slug}`}
                          className="hover:text-ppf-ink"
                        >
                          {article.title}
                        </Link>
                      </h2>

                      <p className="mt-1.5 font-sans text-[length:var(--text-sm)] tabular-nums text-ink/70">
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

                      <p className="mt-3 body-copy">
                        {article.excerpt}
                      </p>

                      <div className="mt-auto pt-6">
                        <Link
                          href={`/blog/${article.slug}`}
                          className="inline-flex items-center gap-1.5 font-sans text-[length:var(--text-sm)] font-semibold text-ppf-green underline decoration-ppf-mid/50 underline-offset-4 transition-colors duration-180 hover:text-ppf-ink"
                        >
                          Read article
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </Container>
      </Section>

      <CtaBand />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Blog", path: "/blog" },
        ])}
      />
    </>
  );
}
