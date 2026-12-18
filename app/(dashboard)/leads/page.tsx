import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CircleAlert,
  Globe2,
  Hammer,
  Radar,
  RefreshCw,
  Workflow,
} from "lucide-react";
import {
  getRateLimitStatus,
  isCompaniesHouseConfigured,
} from "@/lib/companies-house/client";
import { PLAYBOOKS } from "@/lib/leads/playbooks";
import type { PlaybookId } from "@/lib/leads/types";
import { buttonClassName } from "@/components/leads/button-styles";
import {
  OverviewPlaybookBadge,
  OverviewPlaybookBadgeSkeleton,
  OverviewPriorityAndExitsSection,
  OverviewPriorityAndExitsSkeleton,
  OverviewStatsSection,
  OverviewStatsSkeleton,
} from "@/components/leads/sections/overview-sections";
import { PageHeader, Panel, Pill } from "@/components/leads/ui";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: "Overview",
};

const playbookIcons: Record<Exclude<PlaybookId, "custom">, React.ReactNode> = {
  "development-finance": <Hammer className="h-5 w-5" aria-hidden="true" />,
  "foreign-national-btl": <Globe2 className="h-5 w-5" aria-hidden="true" />,
  "bridging-refinance": <RefreshCw className="h-5 w-5" aria-hidden="true" />,
  "commercial-mortgages": <Building2 className="h-5 w-5" aria-hidden="true" />,
};

async function LiveConnectionBanner() {
  // TODO: Cache Components adoption. Added to unblock the build: remove this connection() to re-trigger the error and review the fix options.
  await connection();
  const rate = getRateLimitStatus();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border border-[#ABEFC6] bg-[#ECFDF3] px-4 py-3 text-[#067647] sm:px-5">
      <p className="text-[12.5px] leading-relaxed">
        <span className="font-semibold">
          Live Companies House API connected.
        </span>{" "}
        Requests in the current 5-minute window: {rate.used} / {rate.limit}.
        Discovery caps detail lookups per run to protect your quota.
      </p>
      <Link
        href="/leads/settings"
        className="text-xs font-semibold underline decoration-current/40 underline-offset-4 hover:decoration-current"
      >
        View settings
      </Link>
    </div>
  );
}

export default function LeadsOverviewPage() {
  const mode = isCompaniesHouseConfigured() ? "live" : "demo";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Companies House lead desk"
        title="Find the next borrower before the market does."
        description="Four researched playbooks turn public filings into scored, explainable leads for commercial mortgages, bridging, development finance and foreign national buy-to-let."
        actions={
          <>
            <Link
              href="/leads/pipeline"
              className={buttonClassName({ variant: "secondary" })}
            >
              <Workflow className="h-3.5 w-3.5" aria-hidden="true" />
              Open pipeline
            </Link>
            <Link href="/leads/discover" className={buttonClassName()}>
              <Radar className="h-3.5 w-3.5" aria-hidden="true" />
              Run discovery
            </Link>
          </>
        }
      />
      {mode === "demo" ? (
        <div className="flex flex-wrap items-start justify-between gap-3 border border-[#FEDF89] bg-[#FFFAEB] px-4 py-3 text-[#93370D] sm:px-5">
          <div className="flex max-w-3xl items-start gap-2.5">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="text-[12.5px] leading-relaxed">
              <span className="font-semibold">Demo mode.</span> The dashboard is
              running on clearly-labelled sample companies because{" "}
              <code className="rounded bg-white/60 px-1 py-0.5 text-[11px]">
                COMPANIES_HOUSE_API_KEY
              </code>{" "}
              is not configured. Add a free key to{" "}
              <code className="rounded bg-white/60 px-1 py-0.5 text-[11px]">
                .env.local
              </code>{" "}
              to query live Companies House filings. The scoring, watchlist and
              pipeline all work the same way in both modes.
            </p>
          </div>
          <Link
            href="/leads/settings"
            className="shrink-0 text-xs font-semibold underline decoration-current/40 underline-offset-4 hover:decoration-current"
          >
            Connection settings
          </Link>
        </div>
      ) : (
        <Suspense
          fallback={
            <div className="h-[46px] border border-[#ABEFC6] bg-[#ECFDF3]" />
          }
        >
          <LiveConnectionBanner />
        </Suspense>
      )}
      <Suspense fallback={<OverviewStatsSkeleton />}>
        <OverviewStatsSection />
      </Suspense>
      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ppf-mid">
              Research playbooks
            </p>
            <h2 className="mt-1 font-serif text-2xl text-ppf-green">
              Four ways to farm the register
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-ink/60">
              Each playbook wires advanced search to the right qualification
              endpoints and scoring rules. Run one as-is, or use Custom search
              to build your own SIC and location query.
            </p>
          </div>
          <Link
            href="/leads/discover?playbook=custom"
            className={buttonClassName({ variant: "ghost", size: "sm" })}
          >
            Build a custom search
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {PLAYBOOKS.map((playbook) => (
            <article
              key={playbook.id}
              className="flex flex-col border border-line bg-white p-5 transition-colors hover:border-ppf-mid/40"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[3px] bg-ppf-wash text-ppf-green">
                    {playbookIcons[playbook.id]}
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ppf-mid">
                      {playbook.eyebrow}
                    </p>
                    <h3 className="mt-0.5 font-serif text-xl leading-tight text-ppf-green">
                      {playbook.name}
                    </h3>
                  </div>
                </div>
                <Suspense fallback={<OverviewPlaybookBadgeSkeleton />}>
                  <OverviewPlaybookBadge financeLine={playbook.financeLine} />
                </Suspense>
              </div>

              <p className="mt-3 text-[13px] leading-relaxed text-ink/65">
                {playbook.summary}
              </p>

              <div className="mt-4 border-l-2 border-ppf-soft bg-[#F7F9F8] px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-ppf-mid">
                  Signal
                </p>
                <p className="mt-0.5 text-xs font-semibold text-ppf-green">
                  {playbook.signalTitle}
                </p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-ink/60">
                  {playbook.signalDescription}
                </p>
              </div>

              <ul className="mt-4 flex flex-wrap gap-1.5">
                {playbook.apiCapabilities.map((capability) => (
                  <li key={capability}>
                    <Pill tone="neutral">{capability}</Pill>
                  </li>
                ))}
              </ul>

              <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
                <Link
                  href={`/leads/discover?playbook=${playbook.id}`}
                  className={buttonClassName({ size: "sm" })}
                >
                  Run playbook
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <span className="text-right text-[11px] leading-snug text-ink/45">
                  {playbook.defaultFilters.sicCodes
                    ? `SIC ${playbook.defaultFilters.sicCodes.replace(/,/g, ", ")}`
                    : "Custom criteria"}
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>
      <Suspense fallback={<OverviewPriorityAndExitsSkeleton />}>
        <OverviewPriorityAndExitsSection />
      </Suspense>
      <Panel
        eyebrow="How it works"
        title="From public filing to qualified conversation"
        bodyClassName="p-0"
      >
        <ol className="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
          {[
            {
              step: "01",
              title: "Discover",
              body: "Advanced search pulls active companies by SIC code, company type, location and incorporation date. Overseas entities are searched separately.",
            },
            {
              step: "02",
              title: "Qualify",
              body: "Officers, PSCs and charges are fetched for each shortlisted company. Residency, appointment history and lender watchlist matches become explicit signals.",
            },
            {
              step: "03",
              title: "Score & dedupe",
              body: "Explainable points rank leads 0–100. Shared registered offices are flagged so formation-agent addresses are not mistaken for separate borrowers.",
            },
            {
              step: "04",
              title: "Work the pipeline",
              body: "Save leads, add notes, move stages, copy an outreach brief and export CSV. Suppressed records are blocked from export and flagged do-not-contact.",
            },
          ].map((item) => (
            <li key={item.step} className="px-5 py-4">
              <p className="font-serif text-2xl leading-none text-ppf-soft">
                {item.step}
              </p>
              <h3 className="mt-2 text-sm font-semibold text-ppf-green">
                {item.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-ink/60">
                {item.body}
              </p>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-[#FAFBF9] px-5 py-3 text-[11px] text-ink/50">
          <p>
            UK GDPR: B2B legitimate interest outreach only. Document the lawful
            basis, link to the privacy notice and honour opt-outs immediately.
          </p>
          <span className="font-semibold text-ppf-mid">
            4 finance lines supported
          </span>
        </div>
      </Panel>
    </div>
  );
}
