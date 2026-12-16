import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CircleAlert,
  Clock3,
  Flame,
  Globe2,
  Hammer,
  Radar,
  RefreshCw,
  ShieldOff,
  Workflow,
} from "lucide-react";
import { requireLeadUser } from "@/lib/leads/auth";
import { isCompaniesHouseConfigured, getRateLimitStatus } from "@/lib/companies-house/client";
import {
  daysBetweenIso,
  FINANCE_LINE_LABELS,
  formatDateUk,
  formatRelativeAge,
  todayIso,
} from "@/lib/leads/format";
import { PLAYBOOKS } from "@/lib/leads/playbooks";
import { getLeads } from "@/lib/leads/store";
import type { FinanceLine, PlaybookId, SavedLead } from "@/lib/leads/types";
import { buttonClassName } from "@/components/leads/button-styles";
import {
  EmptyState,
  PageHeader,
  Panel,
  Pill,
  PriorityBadge,
  ScoreRing,
  StatCard,
  StatusBadge,
} from "@/components/leads/ui";

export const metadata: Metadata = {
  title: "Overview",
};

const playbookIcons: Record<Exclude<PlaybookId, "custom">, React.ReactNode> = {
  "development-finance": <Hammer className="h-5 w-5" aria-hidden="true" />,
  "foreign-national-btl": <Globe2 className="h-5 w-5" aria-hidden="true" />,
  "bridging-refinance": <RefreshCw className="h-5 w-5" aria-hidden="true" />,
  "commercial-mortgages": <Building2 className="h-5 w-5" aria-hidden="true" />,
};

function isOpenLead(lead: SavedLead): boolean {
  return !["won", "lost", "suppressed"].includes(lead.status);
}

export default async function LeadsOverviewPage() {
  await requireLeadUser();
  const leads = await getLeads();
  const mode = isCompaniesHouseConfigured() ? "live" : "demo";
  const rate = getRateLimitStatus();
  const today = todayIso();

  const openLeads = leads.filter(isOpenLead);
  const hotLeads = openLeads.filter((lead) => lead.priority === "hot");
  const suppressedLeads = leads.filter((lead) => lead.status === "suppressed");
  const priorityLeads = [...openLeads]
    .sort((left, right) => right.score - left.score)
    .slice(0, 5);

  const exitDue = openLeads
    .filter((lead) => {
      if (!lead.chargeMaturityDate) return false;
      const days = daysBetweenIso(today, lead.chargeMaturityDate);
      return days >= -14 && days <= 180;
    })
    .sort((left, right) =>
      (left.chargeMaturityDate ?? "").localeCompare(right.chargeMaturityDate ?? ""),
    )
    .slice(0, 6);

  const lineCounts = new Map<FinanceLine, number>();
  openLeads.forEach((lead) => {
    lineCounts.set(lead.financeLine, (lineCounts.get(lead.financeLine) ?? 0) + 1);
  });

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
        <div className="flex flex-wrap items-center justify-between gap-3 border border-[#ABEFC6] bg-[#ECFDF3] px-4 py-3 text-[#067647] sm:px-5">
          <p className="text-[12.5px] leading-relaxed">
            <span className="font-semibold">Live Companies House API connected.</span>{" "}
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
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Saved leads"
          value={leads.length}
          detail={`${openLeads.length} open in pipeline`}
          icon={<Workflow className="h-4 w-4" aria-hidden="true" />}
        />
        <StatCard
          label="Hot leads"
          value={hotLeads.length}
          detail="Score 75+ and still open"
          tone={hotLeads.length > 0 ? "hot" : "default"}
          icon={<Flame className="h-4 w-4" aria-hidden="true" />}
        />
        <StatCard
          label="Exit windows"
          value={exitDue.length}
          detail="Estimated short-term maturities within 6 months"
          tone={exitDue.length > 0 ? "warning" : "default"}
          icon={<Clock3 className="h-4 w-4" aria-hidden="true" />}
        />
        <StatCard
          label="Suppressed"
          value={suppressedLeads.length}
          detail="Opt-outs excluded from export and outreach"
          tone={suppressedLeads.length > 0 ? "hot" : "default"}
          icon={<ShieldOff className="h-4 w-4" aria-hidden="true" />}
        />
      </div>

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
          {PLAYBOOKS.map((playbook) => {
            const count = lineCounts.get(playbook.financeLine) ?? 0;
            return (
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
                  <Pill tone={count > 0 ? "positive" : "neutral"}>
                    {count} in pipeline
                  </Pill>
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
            );
          })}
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.25fr_0.95fr]">
        <Panel
          eyebrow="Pipeline warm list"
          title="Priority leads"
          action={
            <Link
              href="/leads/pipeline"
              className={buttonClassName({ variant: "ghost", size: "sm" })}
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
          bodyClassName="p-0"
        >
          {priorityLeads.length ? (
            <ul className="divide-y divide-line">
              {priorityLeads.map((lead) => (
                <li key={lead.id}>
                  <Link
                    href={`/leads/pipeline/${lead.id}`}
                    className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-[#FAFBF9] sm:px-5"
                  >
                    <ScoreRing
                      score={lead.score}
                      priority={lead.priority}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-ppf-green">
                          {lead.companyName}
                        </p>
                        <PriorityBadge priority={lead.priority} />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink/50">
                        <span>{FINANCE_LINE_LABELS[lead.financeLine]}</span>
                        <span aria-hidden="true">·</span>
                        <span>No. {lead.companyNumber}</span>
                        {lead.incorporatedAt ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeAge(lead.incorporatedAt)}</span>
                          </>
                        ) : null}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {lead.signals.slice(0, 2).map((signal) => (
                          <Pill key={signal.key} tone="neutral">
                            {signal.label}
                          </Pill>
                        ))}
                      </div>
                    </div>
                    <StatusBadge status={lead.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-5">
              <EmptyState
                icon={<Radar className="h-7 w-7" aria-hidden="true" />}
                title="No saved leads yet"
                description="Run a playbook or build a custom search, then save qualified companies into the pipeline."
                action={
                  <Link href="/leads/discover" className={buttonClassName()}>
                    Run first discovery
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                }
              />
            </div>
          )}
        </Panel>

        <Panel
          eyebrow="Bridging & refinance"
          title="Charge exit watchlist"
          action={
            <Link
              href="/leads/discover?playbook=bridging-refinance"
              className={buttonClassName({ variant: "ghost", size: "sm" })}
            >
              Find charges
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
          bodyClassName="p-0"
        >
          {exitDue.length ? (
            <ul className="divide-y divide-line">
              {exitDue.map((lead) => {
                const days = lead.chargeMaturityDate
                  ? daysBetweenIso(today, lead.chargeMaturityDate)
                  : 0;
                const windowOpen = lead.exitWindowDate
                  ? today >= lead.exitWindowDate
                  : false;
                return (
                  <li key={lead.id}>
                    <Link
                      href={`/leads/pipeline/${lead.id}`}
                      className="block px-4 py-3.5 transition-colors hover:bg-[#FAFBF9] sm:px-5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ppf-green">
                            {lead.companyName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-ink/50">
                            {lead.exitLenderName ?? "Watchlist lender"} · No.{" "}
                            {lead.companyNumber}
                          </p>
                        </div>
                        <Pill tone={windowOpen ? "warning" : "info"}>
                          {days < 0
                            ? `${Math.abs(days)}d past est. maturity`
                            : `${days}d to maturity`}
                        </Pill>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink/55">
                        <span className="inline-flex items-center gap-1">
                          <Clock3 className="h-3 w-3" aria-hidden="true" />
                          Est. maturity{" "}
                          {formatDateUk(lead.chargeMaturityDate)}
                        </span>
                        <span>
                          {windowOpen
                            ? "Exit window open now"
                            : `Window opens ${formatDateUk(lead.exitWindowDate)}`}
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="p-5">
              <EmptyState
                icon={<RefreshCw className="h-7 w-7" aria-hidden="true" />}
                title="No upcoming charge maturities"
                description="Run the Bridging & Refinance playbook and save watchlist-lender matches. Estimated maturity uses your term settings."
              />
            </div>
          )}
        </Panel>
      </div>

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
