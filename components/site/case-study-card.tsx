import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { CaseStudy } from "@/lib/content/case-studies";

export function CaseStudyCard({
  study,
  showImage = true,
  featured = false,
}: {
  study: CaseStudy;
  showImage?: boolean;
  featured?: boolean;
}) {
  return (
    <article
      id={study.slug}
      className={`group flex h-full flex-col border border-line bg-white ${featured ? "lg:grid lg:grid-cols-12" : ""
        }`}
    >
      {showImage ? (
        <div
          className={`relative w-full overflow-clip bg-cream-dark ${featured
              ? "aspect-[16/10] lg:col-span-5 lg:aspect-auto lg:min-h-full"
              : "aspect-[4/3]"
            }`}
        >
          <Image
            src={study.image.src}
            alt={study.image.alt}
            fill
            sizes={
              featured
                ? "(max-width: 1024px) 100vw, 45vw"
                : "(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            }
            className="object-cover"
          />
        </div>
      ) : null}
      <div
        className={`flex flex-1 flex-col p-6 sm:p-7 ${featured ? "lg:col-span-7 lg:p-9" : ""
          }`}
      >
        <h3 className="text-balance font-serif text-[length:var(--text-body)] font-semibold leading-snug text-ppf-green">
          {study.headline}
        </h3>
        <p className="mt-1.5 font-sans text-[length:var(--text-sm)] text-ink/70">
          {study.loanType}, {study.location}
        </p>

        <dl className="mt-4 grid grid-cols-2 gap-3 border-y border-line py-3.5 sm:grid-cols-3">
          <div>
            <dt className="font-sans text-[length:var(--text-sm)] font-medium text-ink/70">
              Loan amount
            </dt>
            <dd className="mt-0.5 font-serif text-[length:var(--text-body)] font-medium tabular-nums text-ppf-green">
              {study.amount}
            </dd>
          </div>
          <div>
            <dt className="font-sans text-[length:var(--text-sm)] font-medium text-ink/70">
              Leverage
            </dt>
            <dd className="mt-0.5 font-serif text-[length:var(--text-body)] font-medium tabular-nums text-ppf-green">
              {study.ltv}
            </dd>
          </div>
          {study.term ? (
            <div className="col-span-2 sm:col-span-1">
              <dt className="font-sans text-[length:var(--text-sm)] font-medium text-ink/70">
                Term and structure
              </dt>
              <dd className="mt-0.5 font-sans text-[length:var(--text-sm)] font-medium text-ink/85">
                {study.term}
              </dd>
            </div>
          ) : null}
        </dl>

        <div className="mt-5 space-y-4">
          <div>
            <p className="font-sans text-[length:var(--text-sm)] font-semibold text-ppf-ink">
              Challenge
            </p>
            <p className="mt-1 text-[length:var(--text-body)] leading-[1.65] text-ink/80">
              {study.challenge}
            </p>
          </div>
          <div>
            <p className="font-sans text-[length:var(--text-sm)] font-semibold text-ppf-ink">
              How PPF helped and outcome
            </p>
            <p className="mt-1 text-[length:var(--text-body)] leading-[1.65] text-ink/80">
              {study.outcome}
            </p>
          </div>
        </div>

        <div className="mt-auto pt-6">
          <Link
            href={`/${study.serviceSlug}`}
            className="inline-flex items-center gap-1.5 font-sans text-[length:var(--text-sm)] font-semibold text-ppf-green underline decoration-ppf-mid/50 underline-offset-4 transition-colors duration-180 hover:text-ppf-ink"
          >
            {study.serviceLabel}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
