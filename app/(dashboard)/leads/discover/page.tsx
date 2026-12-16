import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CircleAlert,
  Database,
  Info,
  Radar,
  SlidersHorizontal,
  Timer,
} from "lucide-react";
import { requireLeadUser } from "@/lib/leads/auth";
import {
  discoverLeads,
  discoveryFinanceLineLabel,
} from "@/lib/leads/discovery";
import { FINANCE_LINE_LABELS, formatDateTimeUk } from "@/lib/leads/format";
import {
  COMPANY_TYPE_OPTIONS,
  getPlaybook,
  normaliseDateInput,
  PLAYBOOKS,
  playbookDefaultFilters,
  type LeadDiscoveryFilters,
} from "@/lib/leads/playbooks";
import { getLeadSettings, getSavedLeadIdMap } from "@/lib/leads/store";
import type { FinanceLine, PlaybookId } from "@/lib/leads/types";
import { buttonClassName } from "@/components/leads/button-styles";
import { LeadDiscoveryCard } from "@/components/leads/lead-discovery-card";
import { SubmitButton } from "@/components/leads/submit-button";
import {
  EmptyState,
  inputClass,
  labelClass,
  PageHeader,
  Panel,
  Pill,
  selectClass,
} from "@/components/leads/ui";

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

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireLeadUser();
  const params = await searchParams;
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

  const filters: LeadDiscoveryFilters = {
    playbook: playbookId,
    financeLine,
    query: hasKey(params, "query") ? first(params.query) : (defaults.query ?? ""),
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
    limit,
  };

  const playbook = getPlaybook(playbookId);
  const resolvedFinanceLine: FinanceLine =
    playbook?.financeLine ??
    (financeLine && FINANCE_LINES.includes(financeLine)
      ? financeLine
      : "commercial-mortgages");
  const liveConfigured = Boolean(process.env.COMPANIES_HOUSE_API_KEY?.trim());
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

  const { settings } = await getLeadSettings();
  const result = shouldRun
    ? await discoverLeads(filters, { settings })
    : null;

  const savedIdByNumber =
    result && result.ok
      ? await getSavedLeadIdMap(
          result.candidates.map((candidate) => candidate.companyNumber),
        )
      : new Map<string, number>();

  const playbookTabs: Array<{ id: PlaybookId; label: string }> = [
    ...PLAYBOOKS.map((item) => ({ id: item.id as PlaybookId, label: item.shortName })),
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
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <p>
                Custom search accepts any combination of name keyword, SIC
                codes (comma separated), company type, location and
                incorporation dates. Choose the finance line below to control
                how the results are scored.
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
                Finance line {playbook ? "(set by playbook)" : "(for scoring)"}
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
                Companies to qualify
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
          </div>

          {playbook?.id === "foreign-national-btl" ? (
            <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-ink/55">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ppf-mid" aria-hidden="true" />
              Leave company type as “Any” to run the dual search: registered
              overseas entities plus recent UK property SPVs (SIC 68100/68209).
              Pick a specific company type to run a single query instead.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="inline-flex items-center gap-1.5 text-[11px] text-ink/50">
              <Timer className="h-3.5 w-3.5" aria-hidden="true" />
              Companies House REST limit: 600 requests per 5 minutes per API
              key. Detail qualification is capped per run.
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

      {!result ? (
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
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )
            }
          />
        </Panel>
      ) : !result.ok ? (
        <div className="border border-[#FECDCA] bg-[#FEF3F2] px-5 py-4 text-[#B42318]">
          <div className="flex items-start gap-2.5">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="font-serif text-lg leading-tight">
                Companies House request failed
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed">
                {result.error}
              </p>
              {result.detail ? (
                <p className="mt-1 font-mono text-[11px] text-[#B42318]/70">
                  {result.detail}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href="/leads/settings"
                  className={buttonClassName({ variant: "danger" })}
                >
                  Check API key settings
                </Link>
                <Link
                  href={`/leads/discover?playbook=${playbookId}`}
                  className={buttonClassName({ variant: "secondary" })}
                >
                  Reset filters
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border border-line bg-white px-4 py-3.5 sm:px-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-xl text-ppf-green">
                  {result.playbookName} results
                </h2>
                <Pill tone={result.mode === "live" ? "positive" : "warning"}>
                  {result.mode === "live" ? "Live API" : "Demo data"}
                </Pill>
                <Pill tone="info">
                  {discoveryFinanceLineLabel(result.financeLine)}
                </Pill>
              </div>
              <p className="mt-1 text-xs text-ink/55">
                {result.totalResults} matching compan
                {result.totalResults === 1 ? "y" : "ies"} found ·{" "}
                {result.candidates.length} qualified · generated{" "}
                {formatDateTimeUk(result.fetchedAt)}
              </p>
              <ul className="mt-2 space-y-1">
                {result.queries.map((query) => (
                  <li
                    key={`${query.label}-${query.description}`}
                    className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ink/50"
                  >
                    <SlidersHorizontal
                      className="mt-0.5 h-3 w-3 shrink-0 text-ppf-mid"
                      aria-hidden="true"
                    />
                    <span>
                      <span className="font-semibold text-ink/65">
                        {query.label}
                      </span>
                      {query.totalResults != null
                        ? ` · ${query.totalResults} match${query.totalResults === 1 ? "" : "es"}`
                        : ""}{" "}
                      — {query.description}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink/55">
              <Pill tone="neutral">
                {result.requestsUsed} API call
                {result.requestsUsed === 1 ? "" : "s"} this run
              </Pill>
              <Pill tone="neutral">
                {result.rateLimit.remaining} / {result.rateLimit.limit} window
                budget left
              </Pill>
            </div>
          </div>

          {result.notice ? (
            <div className="flex items-start gap-2 border border-[#FEDF89] bg-[#FFFAEB] px-4 py-2.5 text-[11.5px] leading-relaxed text-[#93370D]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <p>{result.notice}</p>
            </div>
          ) : null}

          {result.candidates.length === 0 ? (
            <Panel eyebrow="No results" title="No companies returned for these filters">
              <EmptyState
                icon={<Radar className="h-7 w-7" aria-hidden="true" />}
                title="Try widening the search"
                description="Remove the name keyword, broaden the SIC codes, extend the incorporation dates, or switch company type to Any. In live mode the register may simply have no new incorporations in this window."
              />
            </Panel>
          ) : (
            <div className="space-y-5">
              {result.candidates.map((candidate) => (
                <LeadDiscoveryCard
                  key={candidate.companyNumber}
                  candidate={candidate}
                  savedLeadId={savedIdByNumber.get(candidate.companyNumber) ?? null}
                />
              ))}
            </div>
          )}

          <div className="flex items-start gap-2 border border-line bg-white px-4 py-3 text-[11px] leading-relaxed text-ink/50">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ppf-mid" aria-hidden="true" />
            <p>
              Companies House never returns email addresses, phone numbers or
              websites. Use the outreach brief for context, then enrich the
              named decision makers in your approved B2B tool. Record a lawful
              basis, honour opt-outs immediately and avoid contacting
              individuals who have asked not to be marketed to.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
