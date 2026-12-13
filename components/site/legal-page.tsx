import type { ReactNode } from "react";
import { PageHero } from "./page-hero";
import { Container, Section } from "./section";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbSchema } from "@/lib/schema";

export function LegalPage({
  title,
  intro,
  updated,
  path,
  children,
}: {
  title: string;
  intro: string;
  updated?: string;
  path: string;
  children: ReactNode;
}) {
  return (
    <>
      <PageHero
        title={title}
        intro={intro}
        crumbs={[{ name: title }]}
      />
      <Section tone="white">
        <Container>
          <div className="mx-auto max-w-3xl">
            {updated ? (
              <p className="mb-8 font-sans text-[length:var(--text-sm)] font-medium text-ink/70">
                Last updated: {updated}
              </p>
            ) : null}
            <div className="max-w-[65ch] space-y-7 text-[length:var(--text-body)] leading-[1.68] text-ink/80 [&_a]:text-ppf-green [&_a]:underline [&_a]:decoration-ppf-mid/50 [&_a]:underline-offset-4 [&_h2]:mt-10 [&_h2]:font-serif [&_h2]:text-[length:var(--text-heading)] [&_h2]:leading-[1.12] [&_h2]:text-ppf-green [&_h3]:mt-6 [&_h3]:font-serif [&_h3]:text-[length:var(--text-body)] [&_h3]:font-semibold [&_h3]:text-ppf-green [&_li]:mt-2 [&_li]:pl-1 [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:list-disc [&_ul]:pl-5">
              {children}
            </div>
          </div>
        </Container>
      </Section>
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: title, path },
        ])}
      />
    </>
  );
}
