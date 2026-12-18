import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  Landmark,
} from "lucide-react";
import {
  Container,
  Section,
  SectionHeading,
  TextLink,
  Stat,
} from "@/components/site/section";
import { CaseStudyCard } from "@/components/site/case-study-card";
import { HomeHeroFilm } from "@/components/site/home-hero-film";
import { CtaBand } from "@/components/site/cta-band";
import { FaqList } from "@/components/site/faq-list";
import { JsonLd } from "@/components/seo/json-ld";
import { faqSchema } from "@/lib/schema";
import { pageMetadata } from "@/lib/seo";
import { SERVICES } from "@/lib/content/services";
import { getHomeProjects } from "@/lib/payload/queries";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = pageMetadata({
  title: "Private Property Finance | UK Property Finance Broker",
  description:
    "Bridging, development finance, commercial and foreign national buy-to-let mortgages from £100k to £20m across the UK. Speak to an experienced property finance broker.",
  path: "/",
});

const reasons = [
  {
    title: "Lender-side credit experience, broker independence",
    body: "With more than 20 years in property finance, including senior relationship management roles at high street banks and specialist property lenders, we know how credit committees assess risk, and we write the credit paper so your proposal is judged on its strengths.",
  },
  {
    title: "High street, challenger, specialist and private lenders",
    body: "We work across high street banks, challenger banks, specialist property lenders, private credit funds and family offices, matching your property and timescale to lenders with genuine appetite.",
  },
  {
    title: "A named broker, not a portal",
    body: "You deal directly with one experienced broker from first conversation to completion. We pick up the phone, and we will tell you early if a deal will not work.",
  },
];

const steps = [
  {
    title: "Tell us about the deal",
    body: "A 15-minute call or our short enquiry form: property, loan amount, and timescale.",
  },
  {
    title: "We approach the right lenders",
    body: "We shortlist suitable lenders, sense-check the structure and present indicative terms in plain English.",
  },
  {
    title: "We manage it to completion",
    body: "We coordinate valuers, monitoring surveyors, solicitors and the lender through to drawdown.",
  },
];

const homeFaqs = [
  {
    question: "How does a property finance broker get paid?",
    answer:
      "We are paid by a broker fee, a commission from the lender, or a combination of both. The basis is explained and agreed in writing before we start work, so there are no surprises at completion.",
  },
  {
    question: "Do I need a solicitor if I use a broker?",
    answer:
      "Yes. A broker arranges the finance; a solicitor handles the legal work, searches and security. We work alongside your solicitor and can introduce firms experienced in commercial and specialist property finance if needed.",
  },
  {
    question: "How much can I borrow?",
    answer:
      "It depends on the deal type, the property, your experience and the lender. We arrange facilities from £100,000 to £20 million. Use our enquiry form for an indicative position, then we will confirm what is realistic.",
  },
  {
    question: "Where in the UK do you arrange property finance?",
    answer:
      "We arrange property finance across the UK. We are based in Manchester, with London meetings by appointment, and work with investors, developers and businesses nationwide as well as overseas clients investing in UK property.",
  },
];

export default async function Home() {
  const { featured: featuredStudy, secondary: secondaryStudies } =
    await getHomeProjects();

  return (
    <>
      <section className="relative isolate flex min-h-[100svh] flex-col justify-end overflow-clip bg-ppf-deep sm:min-h-[min(100dvh,58rem)]">
        <HomeHeroFilm
          desktopSrc="/images/London-Trainline-hero-1080p.mp4"
          mobileSrc="/images/London-Trainline-hero-720p.mp4"
          posterSrc="/images/London-Trainline-hero-poster.jpg"
        />

        {/* Top vignette for transparent header legibility + lower horizon clearing. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,36,32,0.58)_0%,rgba(0,36,32,0.12)_22%,rgba(0,36,32,0)_38%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,rgba(0,36,32,0.92)_0%,rgba(0,36,32,0.62)_30%,rgba(0,36,32,0.16)_58%,rgba(0,36,32,0)_80%)]"
        />

        <Container className="relative z-10 pb-12 pt-32 sm:pb-16 lg:pb-20">
          <div className="max-w-[60rem]">
            <h1 className="font-serif text-[clamp(2.9rem,6.2vw,5.5rem)] leading-[0.98] tracking-[-0.03em] text-cream [text-shadow:0_2px_28px_rgba(0,36,32,0.45)]">
              Property finance from the lender&rsquo;s side of the table
            </h1>
            <p className="mt-6 max-w-xl text-[length:var(--text-body)] leading-[1.6] text-cream/90 [text-shadow:0_1px_16px_rgba(0,36,32,0.45)]">
              Commercial, bridging, development and overseas buy-to-let finance
              from £100,000 to £20 million across the UK.
            </p>
            <div className="mt-8">
              <Link href="/contact-us#enquiry-form" className="btn-light">
                Discuss your finance requirements
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Container>
      </section>

      {/* Editorial Introduction */}
      <Section tone="cream">
        <Container>
          <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-7">
              <h2 className="font-serif text-[length:var(--text-heading)] leading-[1.1] tracking-[-0.02em] text-ppf-green">
                A credit paper written properly opens doors that a standard
                application form will not.
              </h2>
              <p className="mt-5 body-copy">
                Private Property Finance is a founder-led property finance
                brokerage arranging commercial mortgages, non-regulated bridging
                loans, development finance and buy-to-let mortgages for
                foreign nationals and expats across the UK.
              </p>
              <p className="mt-4 body-copy">
                Based in Manchester, with London meetings by appointment. We work
                with investors, developers and businesses across the UK, and
                overseas clients investing in UK property.
              </p>
            </div>
            <div className="flex flex-col justify-between border-t border-line pt-6 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
              <div>
                <h3 className="font-serif text-[length:var(--text-body)] font-semibold leading-snug text-ppf-green">
                  International and complex structures
                </h3>
                <p className="mt-3 body-copy">
                  Buying through a UK company while living overseas? Whether you
                  are a UK developer acquiring a site with planning, a trading
                  business buying its own premises, or an overseas investor
                  purchasing via a UK SPV, we match the case to lenders who
                  understand the structure.
                </p>
              </div>
              <div className="mt-6">
                <TextLink href="/about-us">More about how we work</TextLink>
              </div>
            </div>
          </div>

          <div className="mt-12 grid gap-8 border-t border-line pt-8 sm:grid-cols-3">
            <Stat value="£100k–£20m" label="Typical facility range" />
            <Stat value="20+ years" label="Lender-side property finance experience" />
            <Stat value="Direct" label="Founder-led contact from call to completion" />
          </div>
        </Container>
      </Section>

      {/* Editorial Service List */}
      <Section tone="white" id="services">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHeading
              title="Four specialist property finance lines"
              intro="Each facility type is judged on different fundamentals. Select a service to see how lenders assess it, or talk to us if your deal spans more than one."
            />
            <TextLink href="/services" className="mb-1">
              Compare all services
            </TextLink>
          </div>

          <div className="mt-10 divide-y divide-line border-y border-line">
            {SERVICES.map((service) => (
              <article
                key={service.slug}
                className="group grid items-start gap-6 py-8 transition-colors duration-180 ease-out-expo hover:bg-cream/50 sm:px-4 lg:grid-cols-12 lg:items-center lg:gap-10"
              >
                <div className="lg:col-span-4">
                  <h3 className="font-serif text-[length:var(--text-body)] font-semibold leading-snug text-ppf-green">
                    <Link
                      href={`/${service.slug}`}
                      className="hover:text-ppf-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00665C]"
                    >
                      {service.card.title}
                    </Link>
                  </h3>
                  <p className="mt-1.5 font-sans text-[length:var(--text-sm)] tabular-nums text-ink/70">
                    {service.facts[0]?.value}, {service.facts[2]?.value}
                  </p>
                </div>

                <p className="body-copy lg:col-span-5">
                  {service.card.body}
                </p>

                <div className="flex items-center justify-start lg:col-span-3 lg:justify-end">
                  <Link
                    href={`/${service.slug}`}
                    className="link-arrow"
                  >
                    Explore {service.navLabel.toLowerCase()}
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </Container>
      </Section>

      {/* Featured Transactions */}
      <Section tone="cream">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHeading
              title="Recent deals we have arranged"
              intro="Real examples showing the property, loan amount, leverage, challenge and how PPF helped. Photographs are illustrative to protect client confidentiality."
            />
            <TextLink href="/case-studies" className="mb-1">
              View all completed transactions
            </TextLink>
          </div>

          {featuredStudy ? (
            <div className="mt-10">
              <CaseStudyCard study={featuredStudy} featured />
            </div>
          ) : null}

          <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {secondaryStudies.map((study) => (
              <CaseStudyCard key={study.slug} study={study} />
            ))}
          </div>
        </Container>
      </Section>

      {/* Deep Green Statement Band — Why Clients Use Us (Horizontal Pacing Break) */}
      <Section tone="navy">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-6 border-b border-cream/15 pb-10">
            <div className="max-w-3xl">
              <h2 className="font-serif text-[length:var(--text-heading)] leading-[1.1] tracking-[-0.02em] text-cream">
                Experience on both sides of the credit table
              </h2>
              <p className="mt-4 body-copy-light">
                We arrange finance for investors, developers and business owners
                across the UK, and we know what makes a credit committee say
                yes.
              </p>
            </div>
            <TextLink href="/team" light className="mb-1">
              Meet the team
            </TextLink>
          </div>

          <div className="mt-10 grid gap-10 lg:grid-cols-3 lg:gap-12">
            {reasons.map((reason) => (
              <div key={reason.title} className="space-y-3">
                <h3 className="font-serif text-[length:var(--text-body)] font-semibold leading-snug text-cream">
                  {reason.title}
                </h3>
                <p className="body-copy-light">
                  {reason.body}
                </p>
              </div>
            ))}
          </div>
        </Container>
      </Section>

      {/* Process Section */}
      <Section tone="white">
        <Container>
          <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-4">
              <SectionHeading
                title="Three steps, one point of contact"
                intro="The process is straightforward. You stay with one experienced broker who owns the file from first call to completion."
              />
              <div className="mt-8">
                <Link
                  href="/contact-us#enquiry-form"
                  className="btn-primary w-fit"
                >
                  Discuss your finance requirements
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
            <div className="grid gap-8 lg:col-span-8">
              {steps.map((step, index) => (
                <div
                  key={step.title}
                  className="grid gap-4 border-t border-line pt-6 sm:grid-cols-[auto_1fr] sm:gap-8"
                >
                  <span className="font-serif text-[length:var(--text-heading)] leading-none tabular-nums text-ppf-ink">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="font-serif text-[length:var(--text-body)] font-semibold text-ppf-green">
                      {step.title}
                    </h3>
                    <p className="mt-2 body-copy">
                      {step.body}
                    </p>
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap gap-8 border-t border-line pt-6">
                <div className="flex items-center gap-2 text-[length:var(--text-sm)] text-ink/80">
                  <Landmark
                    className="h-4 w-4 text-ppf-ink"
                    aria-hidden="true"
                  />
                  High street, specialist and private lenders
                </div>
                <div className="flex items-center gap-2 text-[length:var(--text-sm)] text-ink/80">
                  <Building2
                    className="h-4 w-4 text-ppf-ink"
                    aria-hidden="true"
                  />
                  Commercial, investment residential and land
                </div>
                <div className="flex items-center gap-2 text-[length:var(--text-sm)] text-ink/80">
                  <BadgeCheck
                    className="h-4 w-4 text-ppf-ink"
                    aria-hidden="true"
                  />
                  Straight answers, early
                </div>
              </div>
            </div>
          </div>
        </Container>
      </Section>

      <FaqList faqs={homeFaqs} id="home-faqs" />

      <CtaBand />
      <JsonLd data={faqSchema(homeFaqs)} />
    </>
  );
}
