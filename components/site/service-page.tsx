import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import {
  Container,
  Section,
  SectionHeading,
  TextLink,
} from "./section";
import { PageHero } from "./page-hero";
import { FaqList } from "./faq-list";
import { CaseStudyCard } from "./case-study-card";
import { EnquiryForm } from "@/components/forms/enquiry-form";
import { JsonLd } from "@/components/seo/json-ld";
import {
  breadcrumbSchema,
  caseStudySchema,
  faqSchema,
  serviceHowToSchema,
  serviceSchema,
} from "@/lib/schema";
import { SITE } from "@/lib/content/site";
import { getProjectBySlug } from "@/lib/payload/queries";
import { SERVICES, type Service } from "@/lib/content/services";

export async function ServicePage({ service }: { service: Service }) {
  const example = service.example
    ? await getProjectBySlug(service.example.caseSlug)
    : undefined;
  const related = SERVICES.filter((item) =>
    service.related.includes(item.slug)
  );
  const howTo = serviceHowToSchema(service);

  return (
    <>
      <PageHero
        title={service.h1}
        intro={service.intro}
        crumbs={[
          { name: "Services", href: "/services" },
          { name: service.navLabel },
        ]}
        image={service.image}
        actions={
          <Link href="#enquiry" className="btn-primary">
            Discuss your finance requirements
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        }
      />

      {service.facts.length ? (
        <section aria-label="Facility overview" className="border-b border-line bg-white py-8">
          <Container>
            <dl className="grid gap-6 sm:grid-cols-3">
              {service.facts.map((fact) => (
                <div key={fact.label}>
                  <dt className="font-sans text-[length:var(--text-sm)] font-medium text-ink/70">
                    {fact.label}
                  </dt>
                  <dd className="mt-1 font-serif text-[length:var(--text-body)] font-medium tabular-nums text-ppf-green">
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>
          </Container>
        </section>
      ) : null}

      {service.sections.map((section, index) => (
        <Section
          key={section.id}
          id={section.id}
          tone={index % 2 === 1 ? "white" : "cream"}
        >
          <Container>
            <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
              <div className="lg:col-span-4">
                <h2 className="font-serif text-[length:var(--text-heading)] leading-[1.1] tracking-[-0.02em] text-ppf-green">
                  {section.title}
                </h2>
                {section.intro ? (
                  <p className="mt-4 body-copy">
                    {section.intro}
                  </p>
                ) : null}
              </div>
              <div className="lg:col-span-8">
                {section.body ? (
                  <p className="body-copy">{section.body}</p>
                ) : null}

                {section.items ? (
                            section.numbered ? (
                              <ol className="list-none space-y-0">
                                {section.items.map((item, itemIndex) => (
                                  <li
                                    key={item.title}
                                    className="border-t border-line py-5 first:border-t-0"
                                  >
                                    <div className="flex items-start gap-4">
                                      <span className="font-serif text-[length:var(--text-body)] font-semibold leading-snug tabular-nums text-ppf-ink">
                                        {itemIndex + 1}
                                      </span>
                                      <div>
                                        <h3 className="font-serif text-[length:var(--text-body)] font-semibold leading-snug text-ppf-green">
                                          {item.title}
                                        </h3>
                                        <p className="mt-1.5 body-copy">
                                          {item.body}
                                        </p>
                                      </div>
                                    </div>
                                  </li>
                                ))}
                              </ol>
                            ) : (
                              <ul className="grid list-none gap-x-10 gap-y-0 sm:grid-cols-2">
                                {section.items.map((item) => (
                                  <li
                                    key={item.title}
                                    className="border-t border-line py-5 first:border-t-0 sm:[&:nth-child(2)]:border-t-0"
                                  >
                                    <div className="flex items-start gap-4">
                                      <Check
                                        className="mt-1.5 h-3.5 w-3.5 shrink-0 text-ppf-ink"
                                        aria-hidden="true"
                                      />
                                        <div>
                                          <h3 className="font-serif text-[length:var(--text-body)] font-semibold leading-snug text-ppf-green">
                                            {item.title}
                                          </h3>
                                          <p className="mt-1.5 body-copy">
                                            {item.body}
                                          </p>
                                        </div>
                                      </div>
                        </li>
                      ))}
                      </ul>
                    )
                    ) : null}

                    {section.note ? (
                      <p className="mt-6 border-l-2 border-ppf-mid pl-4 body-copy">
                        {section.note}
                      </p>
                    ) : null}
                  </div>
            </div>
          </Container>
        </Section>
      ))}

      {example ? (
        <Section tone="sand">
          <Container>
            <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-16">
              <div className="lg:col-span-5">
                <h2 className="font-serif text-[length:var(--text-heading)] leading-[1.1] tracking-[-0.02em] text-ppf-green">
                  {service.example?.heading ??
                    `A recent ${service.navLabel.toLowerCase()} case`}
                </h2>
                <p className="mt-5 body-copy">{service.example?.text}</p>
                <TextLink href="/case-studies" className="mt-6">
                  View all completed transactions
                </TextLink>
              </div>
              <div className="lg:col-span-7">
                <CaseStudyCard study={example} showImage={false} />
              </div>
            </div>
          </Container>
        </Section>
      ) : null}

      <FaqList faqs={service.faqs} />

      <Section tone="cream" id="enquiry" className="scroll-mt-24">
        <Container>
          <div className="grid gap-10 lg:grid-cols-12 lg:gap-14">
            <div className="lg:col-span-5">
              <h2 className="font-serif text-[length:var(--text-heading)] leading-[1.1] tracking-[-0.02em] text-ppf-green">
                {service.cta.title}
              </h2>
              <p className="mt-5 body-copy">{service.cta.body}</p>

              <div className="mt-8 space-y-5 border-t border-line pt-6">
                <div>
                  <p className="font-sans text-[length:var(--text-sm)] font-semibold text-ppf-ink">
                    Call
                  </p>
                  <a
                    href={`tel:${SITE.phoneHref}`}
                    className="mt-1 block font-serif text-[length:var(--text-body)] font-medium tabular-nums text-ppf-green hover:text-ppf-ink"
                  >
                    {SITE.phone}
                  </a>
                </div>
                <div>
                  <p className="font-sans text-[length:var(--text-sm)] font-semibold text-ppf-ink">
                    Email
                  </p>
                  <a
                    href={`mailto:${SITE.email}`}
                    className="mt-1 block text-[length:var(--text-sm)] font-semibold text-ppf-green underline decoration-ppf-mid/50 underline-offset-4"
                  >
                    {SITE.email}
                  </a>
                </div>
                <p className="text-[length:var(--text-sm)] leading-relaxed text-ink/75">
                  {SITE.hours}. We aim to reply the same working day. There is
                  no obligation and no charge for the first conversation.
                </p>
              </div>
            </div>
            <div className="lg:col-span-7">
              <EnquiryForm
                defaultService={service.formValue}
                source={`/${service.slug}`}
              />
            </div>
          </div>
        </Container>
      </Section>

      {related.length ? (
        <Section tone="white">
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-6">
              <SectionHeading
                title="Other property finance we arrange"
              />
              <TextLink href="/services" className="mb-1">
                All services
              </TextLink>
            </div>
            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              {related.map((item) => (
                <Link
                  key={item.slug}
                  href={`/${item.slug}`}
                  className="group border border-line p-6 transition-colors duration-180 ease-out-expo hover:bg-cream"
                >
                  <h3 className="font-serif text-[length:var(--text-body)] font-semibold text-ppf-green">
                    {item.name}
                  </h3>
                  <p className="mt-2 body-copy">
                    {item.card.body}
                  </p>
                  <span className="mt-5 inline-flex items-center gap-2 font-sans text-[length:var(--text-sm)] font-semibold text-ppf-ink">
                    Explore {item.navLabel.toLowerCase()}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </div>
          </Container>
        </Section>
      ) : null}

      <JsonLd data={serviceSchema(service)} />
      {howTo ? <JsonLd data={howTo} /> : null}
      {example ? <JsonLd data={caseStudySchema(example)} /> : null}
      <JsonLd data={faqSchema(service.faqs)} />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Services", path: "/services" },
          { name: service.navLabel, path: `/${service.slug}` },
        ])}
      />
    </>
  );
}
