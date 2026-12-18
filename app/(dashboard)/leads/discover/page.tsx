import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  Database,
  Info,
  Radar,
  Timer,
} from "lucide-react";
import { FINANCE_LINE_LABELS } from "@/lib/leads/format";
import {
  COMPANY_TYPE_OPTIONS,
  getPlaybook,
  normaliseDateInput,
  parseChargesFilter,
  parsePage,
  PLAYBOOKS,
  playbookDefaultFilters,
  type LeadDiscoveryFilters,
} from "@/lib/leads/playbooks";
import type { FinanceLine, PlaybookId } from "@/lib/leads/types";
import { buttonClassName } from "@/components/leads/button-styles";
import {
  DiscoverFormFallback,
  DiscoverResultsSection,
  DiscoverResultsSkeleton,
} from "@/components/leads/sections/discover-sections";
import { SubmitButton } from "@/components/leads/submit-button";
import {
  EmptyState,
  inputClass,
  labelClass,
  PageHeader,
  Panel,
  selectClass,
} from "@/components/leads/ui";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: "Discover",
};

type SearchParams = Record<string, string | string[] | undefined>;

const FINANCE_LINES: FinanceLine[] = [
  "commercial-mortgages",
  "bridging-loans",
  "development-finance",
  "foreign-national-buy-to-let-mortgages",
];

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function hasKey(params: SearchParams, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(params, key);
}

function resolvePlaybookId(value: string): PlaybookId {
  if (value === "custom") return "custom";
  if (PLAYBOOKS.some((playbook) => playbook.id === value)) {
    return value as PlaybookId;
  }
  return "development-finance";
}

export default function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const liveConfigured = Boolean(process.env.COMPANIES_HOUSE_API_KEY?.trim());
  const playbookTabs: Array<{ id: PlaybookId; label: string }> = [
    ...PLAYBOOKS.map((item) => ({
      id: item.id as PlaybookId,
      label: item.shortName,
    })),
    { id: "custom", label: "Custom search" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Discovery workbench"
        title="Hunt the register for live signals."
        description="Pick a researched playbook or combine SIC codes, location, company type and incorporation dates. Companies House advanced search only accepts one SIC code in the web UI — the API lets one query span several."
        actions={
          <Link
            href="/leads/pipeline"
            className={buttonClassName({ variant: "secondary" })}
          >
            Saved pipeline
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
      />

      <Suspense fallback={<DiscoverFormFallback />}>
        {searchParams.then((params) => {
          const submitted = Object.keys(params).length > 0;
          const playbookId = resolvePlaybookId(first(params.playbook));
          const defaults = playbookDefaultFilters(playbookId);
          const financeLineParam = first(params.financeLine);
          const financeLine: FinanceLine | undefined = FINANCE_LINES.includes(
            financeLineParam as FinanceLine,
          )
            ? (financeLineParam as FinanceLine)
            : undefined;

          const limitParam = first(params.limit);
          const limit = hasKey(params, "limit")
            ? Math.min(8, Math.max(3, Number(limitParam) || 5))
            : (defaults.limit ?? 5);
          const page = parsePage(first(params.page));
          const chargesFilter = hasKey(params, "chargesFilter")
            ? parseChargesFilter(first(params.chargesFilter))
            : (defaults.chargesFilter ?? "all");

          const filters: LeadDiscoveryFilters = {
            playbook: playbookId,
            financeLine,
            query: hasKey(params, "query")
              ? first(params.query)
              : (defaults.query ?? ""),
            sicCodes: hasKey(params, "sicCodes")
              ? first(params.sicCodes)
              : (defaults.sicCodes ?? ""),
            companyType: hasKey(params, "companyType")
              ? first(params.companyType)
              : (defaults.companyType ?? ""),
            location: hasKey(params, "location")
              ? first(params.location)
              : (defaults.location ?? ""),
            incorporatedFrom: hasKey(params, "incorporatedFrom")
              ? normaliseDateInput(first(params.incorporatedFrom))
              : (defaults.incorporatedFrom ?? ""),
            incorporatedTo: hasKey(params, "incorporatedTo")
              ? normaliseDateInput(first(params.incorporatedTo))
              : (defaults.incorporatedTo ?? ""),
            chargesFilter,
            limit,
            page,
          };

          const playbook = getPlaybook(playbookId);
          const resolvedFinanceLine: FinanceLine =
            playbook?.financeLine ??
            (financeLine && FINANCE_LINES.includes(financeLine)
              ? financeLine
              : "commercial-mortgages");
          const hasCustomCriteria = Boolean(
            filters.query?.trim() ||
              filters.sicCodes?.trim() ||
              filters.companyType?.trim() ||
              filters.location?.trim() ||
              filters.incorporatedFrom?.trim() ||
              filters.incorporatedTo?.trim(),
          );
          const shouldRun =
            playbookId === "custom"
              ? hasCustomCriteria
              : submitted || !liveConfigured;

          return (
            <>
              <div className="flex flex-wrap gap-1.5">
                {playbookTabs.map((tab) => {
                  const active = tab.id === playbookId;
                  return (
                    <Link
                      key={tab.id}
                      href={`/leads/discover?playbook=${tab.id}`}
                      className={
                        active
                          ? "inline-flex h-8 items-center rounded-[3px] bg-ppf-green px-3 text-xs font-semibold text-white"
                          : "inline-flex h-8 items-center rounded-[3px] border border-line bg-white px-3 text-xs font-semibold text-ink/65 transition-colors hover:border-ppf-mid/40 hover:text-ppf-green"
                      }
                    >
                      {tab.label}
                    </Link>
                  );
                })}
              </div>

              <Panel
                eyebrow="Search builder"
                title={
                  playbook
                    ? `${playbook.name} playbook`
                    : "Custom Companies House search"
                }
                action={
                  <Link
                    href={`/leads/discover?playbook=${playbookId}`}
                    className={buttonClassName({ variant: "ghost", size: "sm" })}
                  >
                    Reset to playbook defaults
                  </Link>
                }
              >
                <form method="get" action="/leads/discover" className="space-y-5">
                  <input type="hidden" name="playbook" value={playbookId} />

                  {playbook ? (
                    <div className="grid gap-3 border-l-2 border-ppf-soft bg-[#F7F9F8] px-4 py-3 lg:grid-cols-[1.2fr_0.8fr]">
                      <div>
                        <p className="text-[11px] leading-relaxed text-ink/65">
                          {playbook.summary}
                        </p>
                        <p className="mt-2 text-[11px] leading-relaxed text-ink/55">
                          <span className="font-semibold text-ppf-green">
                            Qualification:
                          </span>{" "}
                          {playbook.qualificationNote}
                        </p>
                      </div>
                      <div className="text-[11px] leading-relaxed text-ink/55">
                        <p className="font-semibold uppercase tracking-[0.12em] text-ppf-mid">
                          Suggested opening
                        </p>
                        <p className="mt-1">{playbook.outreachAngle}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2 border border-[#B9E0D9] bg-[#EDF7F5] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[#005249]">
                      <Info
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <p>
                        Custom search accepts any combination of name keyword,
                        SIC codes (comma separated), company type, location and
                        incorporation dates. Choose the finance line below to
                        control how the results are scored.
                      </p>
                    </div>
                  )}

                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <div>
                      <label htmlFor="query" className={labelClass}>
                        Company name keyword
                      </label>
                      <input
                        id="query"
                        name="query"
                        type="text"
                        defaultValue={filters.query}
                        className={inputClass}
                        placeholder="e.g. Developments"
                      />
                    </div>
                    <div>
                      <label htmlFor="sicCodes" className={labelClass}>
                        SIC codes (comma separated)
                      </label>
                      <input
                        id="sicCodes"
                        name="sicCodes"
                        type="text"
                        defaultValue={filters.sicCodes}
                        className={inputClass}
                        placeholder="e.g. 41100,41202,68100"
                      />
                    </div>
                    <div>
                      <label htmlFor="companyType" className={labelClass}>
                        Company type
                      </label>
                      <select
                        id="companyType"
                        name="companyType"
                        defaultValue={filters.companyType}
                        className={selectClass}
                      >
                        {COMPANY_TYPE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="location" className={labelClass}>
                        Location
                      </label>
                      <input
                        id="location"
                        name="location"
                        type="text"
                        defaultValue={filters.location}
                        className={inputClass}
                        placeholder="e.g. Manchester"
                      />
                    </div>
                    <div>
                      <label htmlFor="incorporatedFrom" className={labelClass}>
                        Incorporated from
                      </label>
                      <input
                        id="incorporatedFrom"
                        name="incorporatedFrom"
                        type="date"
                        defaultValue={filters.incorporatedFrom}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="incorporatedTo" className={labelClass}>
                        Incorporated to
                      </label>
                      <input
                        id="incorporatedTo"
                        name="incorporatedTo"
                        type="date"
                        defaultValue={filters.incorporatedTo}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="financeLine" className={labelClass}>
                        Finance line{" "}
                        {playbook ? "(set by playbook)" : "(for scoring)"}
                      </label>
                      <select
                        id="financeLine"
                        name="financeLine"
                        defaultValue={resolvedFinanceLine}
                        className={selectClass}
                        disabled={Boolean(playbook)}
                      >
                        {FINANCE_LINES.map((line) => (
                          <option key={line} value={line}>
                            {FINANCE_LINE_LABELS[line]}
                          </option>
                        ))}
                      </select>
                      {playbook ? (
                        <input
                          type="hidden"
                          name="financeLine"
                          value={resolvedFinanceLine}
                        />
                      ) : null}
                    </div>
                    <div>
                      <label htmlFor="limit" className={labelClass}>
                        Companies per page
                      </label>
                      <select
                        id="limit"
                        name="limit"
                        defaultValue={String(filters.limit ?? 5)}
                        className={selectClass}
                      >
                        <option value="3">3 companies (~15 API calls)</option>
                        <option value="5">5 companies (~25 API calls)</option>
                        <option value="8">8 companies (~40 API calls)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="chargesFilter" className={labelClass}>
                        Charges / refinance filter
                      </label>
                      <select
                        id="chargesFilter"
                        name="chargesFilter"
                        defaultValue={filters.chargesFilter ?? "all"}
                        className={selectClass}
                      >
                        <option value="all">Any (all companies)</option>
                        <option value="outstanding">
                          Outstanding charges only
                        </option>
                        <option value="completing-12m">
                          Charges completing within 12 months
                        </option>
                      </select>
                    </div>
                  </div>

                  {playbook?.id === "foreign-national-btl" ? (
                    <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-ink/55">
                      <Info
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ppf-mid"
                        aria-hidden="true"
                      />
                      Leave company type as “Any” to run the dual search:
                      registered overseas entities plus recent UK property SPVs
                      (SIC 68100/68209). Pick a specific company type to run a
                      single query instead.
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                    <p className="inline-flex items-center gap-1.5 text-[11px] text-ink/50">
                      <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                      Companies House REST limit: 600 requests per 5 minutes per
                      API key. Detail qualification is capped per run.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/leads/discover?playbook=${playbookId}`}
                        className={buttonClassName({ variant: "ghost" })}
                      >
                        Clear filters
                      </Link>
                      <SubmitButton pendingText="Querying Companies House…">
                        <Radar className="h-3.5 w-3.5" aria-hidden="true" />
                        Run discovery
                      </SubmitButton>
                    </div>
                  </div>
                </form>
              </Panel>

              {!shouldRun ? (
                <Panel
                  eyebrow="Results"
                  title={
                    playbookId === "custom"
                      ? "Build your custom search"
                      : "Ready to search"
                  }
                >
                  <EmptyState
                    icon={<Database className="h-7 w-7" aria-hidden="true" />}
                    title={
                      playbookId === "custom"
                        ? "Add at least one search criterion"
                        : "Choose a playbook and run discovery"
                    }
                    description={
                      playbookId === "custom"
                        ? "Enter a company name keyword, SIC code, location, company type or incorporation date in the form above, then click Run discovery. In live mode nothing is queried until you submit."
                        : "Live mode is on, so we will only query Companies House when you submit the form. The selected playbook is pre-filled above, or adjust any filter first."
                    }
                    action={
                      playbookId === "custom" ? undefined : (
                        <Link
                          href={`/leads/discover?playbook=${playbookId}`}
                          className={buttonClassName()}
                        >
                          Run {playbook?.name ?? "custom search"}
                          <ArrowRight
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        </Link>
                      )
                    }
                  />
                </Panel>
              ) : (
                <Suspense
                  key={JSON.stringify(filters)}
                  fallback={<DiscoverResultsSkeleton count={filters.limit ?? 5} />}
                >
                  <DiscoverResultsSection
                    filters={filters}
                    playbookId={playbookId}
                  />
                </Suspense>
              )}
            </>
          );
        })}
      </Suspense>
    </div>
  );
}
