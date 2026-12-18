import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { PageHero } from "@/components/site/page-hero";
import { Container, Section, SectionHeading } from "@/components/site/section";
import { BlogArticleGrid } from "@/components/site/blog-article-grid";
import { CtaBand } from "@/components/site/cta-band";
import { JsonLd } from "@/components/seo/json-ld";
import type { BlogArticleSummary } from "@/lib/content/blog";
import { getArticles } from "@/lib/payload/queries";
import { blogListSchema, breadcrumbSchema } from "@/lib/schema";
import { pageMetadata } from "@/lib/seo";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = pageMetadata({
  title: "Insights & Articles | Private Property Finance",
  description:
    "Practical guides, lender appetite notes and market insights on UK commercial mortgages, bridging loans, development finance and foreign national buy-to-let.",
  path: "/blog",
});

export default async function BlogIndexPage() {
  const articles = await getArticles();
  const summaries: BlogArticleSummary[] = articles.map(
    ({ content: _content, ...summary }) => summary,
  );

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
          {summaries.length === 0 ? (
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
            <BlogArticleGrid articles={summaries} />
          )}
        </Container>
      </Section>

      <CtaBand />
      <JsonLd data={blogListSchema(summaries)} />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Blog", path: "/blog" },
        ])}
      />
    </>
  );
}
