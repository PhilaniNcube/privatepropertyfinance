import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  Building2,
  Database,
  Info,
  Radar,
  Search,
  Timer,
  UserRound,
  Users,
} from "lucide-react";
import { parseCompanyNumbersInput } from "@/lib/leads/directors-search";
import {
  COMPANY_TYPE_OPTIONS,
  DIRECTOR_SIC_OPTIONS,
  normalizeDirectorSicSelection,
  resolveDirectorSicCodes,
} from "@/lib/leads/playbooks";
import type {
  CompanyStatusFilter,
  DirectorsDataSource,
  DirectorsSearchMode,
  PeopleStatusFilter,
  PeopleViewFilter,
} from "@/lib/leads/types";
import { buttonClassName } from "@/components/leads/button-styles";
import {
  DirectorsFormFallback,
  DirectorsIndexBanner,
  DirectorsIndexBannerSkeleton,
  DirectorsResultsSection,
  DirectorsResultsSkeleton,
} from "@/components/leads/sections/directors-sections";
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
  title: "Directors & PSCs",
};

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function resolveMode(value: string): DirectorsSearchMode {
  return value === "officers" ? "officers" : "companies";
}

function resolveCompanyStatus(value: string): CompanyStatusFilter {
  return value === "all" ? "all" : "active";
}

function resolvePeopleStatus(value: string): PeopleStatusFilter {
  return value === "all" ? "all" : "active";
}

function resolvePeopleView(value: string): PeopleViewFilter {
  if (value === "officers" || value === "pscs") return value;
  return "all";
}

function resolvePage(value: string): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 1) return 1;
  return Math.floor(numeric);
}

function resolveScanOffset(value: string): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) return 0;
  return Math.floor(numeric);
}

function resolveDataSource(value: string): DirectorsDataSource {
  if (value === "index" || value === "live") return value;
  return "auto";
}

export default function DirectorsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const liveConfigured = Boolean(process.env.COMPANIES_HOUSE_API_KEY?.trim());

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Directors & PSCs directory"
        title="Search directors and persons with significant control."
        description="Search across companies by name, number, SIC code or individual residency, or search directly by officer name. Results return a paginated table of individuals — click any row to inspect all companies they are appointed to."
        actions={
          <>
            <Link
              href="/leads/pipeline"
              className={buttonClassName({ variant: "secondary" })}
            >
              Saved pipeline
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link href="/leads/discover" className={buttonClassName()}>
              <Radar className="h-3.5 w-3.5" aria-hidden="true" />
              Lead discovery
            </Link>
          </>
        }
      />
      <Suspense fallback={<DirectorsFormFallback />}>
        {searchParams.then((params) => {
          const mode = resolveMode(first(params.mode));
          const q = first(params.q).trim();
          const residency = (
            first(params.residency) || first(params.location)
          ).trim();
          const rawSicCodes = first(params.sicCodes).trim();
          const sicCodes = normalizeDirectorSicSelection(rawSicCodes);
          const companyType = first(params.companyType).trim();
          const status = resolveCompanyStatus(first(params.status));
          const peopleStatus = resolvePeopleStatus(first(params.peopleStatus));
          const peopleView = resolvePeopleView(first(params.peopleView));
          const page = resolvePage(first(params.page));
          const scanOffset = resolveScanOffset(first(params.scanOffset));
          const source = resolveDataSource(first(params.source));
          const chargesOnly = first(params.chargesOnly) === "1";
          const runRequested = first(params.run) === "1";
          const rawPageSize = first(params.pageSize);
          const formPageSize =
            rawPageSize || (mode === "officers" ? "10" : liveConfigured ? "15" : "10");

          const hasCustomAllowedSubset = Boolean(
            sicCodes &&
              !DIRECTOR_SIC_OPTIONS.some((option) => option.value === sicCodes),
          );
          const explicitCompanyNumbers = parseCompanyNumbersInput(q);
          const bypassTargetSic =
            companyType === "registered-overseas-entity" ||
            Boolean(explicitCompanyNumbers?.length);
          const ignoredSicCodes =
            mode === "companies" && rawSicCodes && !bypassTargetSic
              ? resolveDirectorSicCodes(rawSicCodes).ignoredCodes
              : [];

          const hasCompanyCriteria = Boolean(
            q || residency || rawSicCodes || companyType || chargesOnly,
          );
          const shouldRun =
            mode === "officers"
              ? Boolean(q) || !liveConfigured
              : hasCompanyCriteria ||
                runRequested ||
                Boolean(params.page) ||
                Boolean(params.scanOffset) ||
                !liveConfigured;

          const resultsKey = JSON.stringify({
            mode,
            q,
            residency,
            sicCodes,
            companyType,
            status,
            peopleStatus,
            peopleView,
            page,
            rawPageSize,
            scanOffset,
            source,
            chargesOnly,
            runRequested,
          });

          return (
            <>
              <div className="flex flex-wrap gap-1.5">
                <Link
                  href="/leads/directors?mode=companies"
                  className={
                    mode === "companies"
                      ? "inline-flex h-8 items-center gap-1.5 rounded-[3px] bg-ppf-green px-3 text-xs font-semibold text-white"
                      : "inline-flex h-8 items-center gap-1.5 rounded-[3px] border border-line bg-white px-3 text-xs font-semibold text-ink/65 transition-colors hover:border-ppf-mid/40 hover:text-ppf-green"
                  }
                >
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                  By company — Directors &amp; PSCs
                </Link>
                <Link
                  href="/leads/directors?mode=officers"
                  className={
                    mode === "officers"
                      ? "inline-flex h-8 items-center gap-1.5 rounded-[3px] bg-ppf-green px-3 text-xs font-semibold text-white"
                      : "inline-flex h-8 items-center gap-1.5 rounded-[3px] border border-line bg-white px-3 text-xs font-semibold text-ink/65 transition-colors hover:border-ppf-mid/40 hover:text-ppf-green"
                  }
                >
                  <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                  By officer name
                </Link>
              </div>
              {mode === "companies" && liveConfigured ? (
                <Suspense fallback={<DirectorsIndexBannerSkeleton />}>
                  <DirectorsIndexBanner
                    mode={mode}
                    liveConfigured={liveConfigured}
                  />
                </Suspense>
              ) : null}
              <Panel
                eyebrow="Search register"
                title={
                  mode === "officers"
                    ? "Search Companies House officers by name"
                    : "Search companies to list their directors & PSCs"
                }
                action={
                  <Link
                    href={`/leads/directors?mode=${mode}`}
                    className={buttonClassName({ variant: "ghost", size: "sm" })}
                  >
                    Reset filters
                  </Link>
                }
              >
                <form
                  method="get"
                  action="/leads/directors"
                  className="space-y-5"
                >
                  <input type="hidden" name="mode" value={mode} />
                  <input type="hidden" name="run" value="1" />

                  <div className="flex items-start gap-2 border border-[#B9E0D9] bg-[#EDF7F5] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[#005249]">
                    <Info
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <p>
                      {mode === "officers"
                        ? "Searches Companies House's global officer index by person name and returns a paginated table of matching officers. Click any individual to view all connected companies and registered charges."
                        : "Company searches are restricted to target property & development SIC codes (41100, 41202, 68100, 68209, 68201, 68320), except Registered Overseas Entities and direct company number lookups. Filter by industry, company name, number(s), type or person residency to list matching directors and PSCs."}
                    </p>
                  </div>

                  {mode === "officers" ? (
                    <div className="grid gap-4 md:grid-cols-[1.6fr_0.6fr]">
                      <div>
                        <label htmlFor="officer-q" className={labelClass}>
                          Director / officer name
                        </label>
                        <div className="relative">
                          <Search
                            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink/35"
                            aria-hidden="true"
                          />
                          <input
                            id="officer-q"
                            name="q"
                            type="text"
                            defaultValue={q}
                            className={`${inputClass} pl-8`}
                            placeholder="e.g. James Whitfield"
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="officer-pageSize" className={labelClass}>
                          Results per page
                        </label>
                        <select
                          id="officer-pageSize"
                          name="pageSize"
                          defaultValue={formPageSize}
                          className={selectClass}
                        >
                          <option value="5">5 officers per page</option>
                          <option value="10">10 officers per page</option>
                          <option value="20">20 officers per page</option>
                        </select>
                      </div>
                    </div>
                  ) : (
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                      <div>
                        <label htmlFor="company-q" className={labelClass}>
                          Company name or number(s)
                        </label>
                        <input
                          id="company-q"
                          name="q"
                          type="text"
                          defaultValue={q}
                          className={inputClass}
                          placeholder="e.g. Developments or 01234567, 09876543"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="company-residency"
                          className={labelClass}
                        >
                          Residency
                        </label>
                        <input
                          id="company-residency"
                          name="residency"
                          type="text"
                          list="residency-suggestions"
                          defaultValue={residency}
                          className={inputClass}
                          placeholder="e.g. United Arab Emirates, Hong Kong, Non-UK"
                        />
                        <datalist id="residency-suggestions">
                          <option value="Non-UK" />
                          <option value="United Kingdom" />
                          <option value="United Arab Emirates" />
                          <option value="Hong Kong" />
                          <option value="Singapore" />
                          <option value="Cyprus" />
                          <option value="United States" />
                          <option value="Switzerland" />
                          <option value="Jersey" />
                          <option value="Guernsey" />
                          <option value="British Virgin Islands" />
                        </datalist>
                      </div>
                      <div>
                        <label
                          htmlFor="company-sicCodes"
                          className={labelClass}
                        >
                          Industry (SIC codes)
                        </label>
                        <select
                          id="company-sicCodes"
                          name="sicCodes"
                          defaultValue={sicCodes}
                          className={selectClass}
                        >
                          {DIRECTOR_SIC_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                          {hasCustomAllowedSubset ? (
                            <option value={sicCodes}>
                              Target SICs ({sicCodes.replace(/,/g, ", ")})
                            </option>
                          ) : null}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="company-type" className={labelClass}>
                          Company type
                        </label>
                        <select
                          id="company-type"
                          name="companyType"
                          defaultValue={companyType}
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
                        <label htmlFor="company-status" className={labelClass}>
                          Company status
                        </label>
                        <select
                          id="company-status"
                          name="status"
                          defaultValue={status}
                          className={selectClass}
                        >
                          <option value="active">Active companies only</option>
                          <option value="all">All company statuses</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="people-status" className={labelClass}>
                          Directors &amp; PSCs status
                        </label>
                        <select
                          id="people-status"
                          name="peopleStatus"
                          defaultValue={peopleStatus}
                          className={selectClass}
                        >
                          <option value="active">Active only</option>
                          <option value="all">
                            Active &amp; historical (resigned/ceased)
                          </option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="people-view" className={labelClass}>
                          Show
                        </label>
                        <select
                          id="people-view"
                          name="peopleView"
                          defaultValue={peopleView}
                          className={selectClass}
                        >
                          <option value="all">Directors &amp; PSCs</option>
                          <option value="officers">
                            Directors &amp; officers only
                          </option>
                          <option value="pscs">PSCs only</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="company-pageSize"
                          className={labelClass}
                        >
                          Results per page
                        </label>
                        <select
                          id="company-pageSize"
                          name="pageSize"
                          defaultValue={formPageSize}
                          className={selectClass}
                        >
                          <option value="5">5 per page</option>
                          <option value="10">10 per page</option>
                          <option value="15">15 per page</option>
                          {liveConfigured ? (
                            <>
                              <option value="25">25 per page (Turso index)</option>
                              <option value="50">50 per page (Turso index)</option>
                            </>
                          ) : null}
                        </select>
                      </div>
                      {liveConfigured ? (
                        <div>
                          <label
                            htmlFor="company-chargesOnly"
                            className={labelClass}
                          >
                            Outstanding charges
                          </label>
                          <select
                            id="company-chargesOnly"
                            name="chargesOnly"
                            defaultValue={chargesOnly ? "1" : ""}
                            className={selectClass}
                          >
                            <option value="">Any company</option>
                            <option value="1">
                              Outstanding charges only (Turso index)
                            </option>
                          </select>
                        </div>
                      ) : null}
                      {liveConfigured ? (
                        <div>
                          <label
                            htmlFor="company-source"
                            className={labelClass}
                          >
                            Data source
                          </label>
                          <select
                            id="company-source"
                            name="source"
                            defaultValue={source}
                            className={selectClass}
                          >
                            <option value="auto">
                              Auto (Turso PSC Index if synced)
                            </option>
                            <option value="index">
                              Turso PSC Index (instant, 0 API calls)
                            </option>
                            <option value="live">
                              Live Companies House API (incl. officers)
                            </option>
                          </select>
                        </div>
                      ) : null}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                    <p className="inline-flex items-center gap-1.5 text-[11px] text-ink/50">
                      <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                      Companies House REST limit: 600 requests per 5 minutes.
                      Pagination fetches only the current page slice.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/leads/directors?mode=${mode}`}
                        className={buttonClassName({ variant: "ghost" })}
                      >
                        Clear
                      </Link>
                      <SubmitButton pendingText="Searching…">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        Search {mode === "officers" ? "officers" : "directors & PSCs"}
                      </SubmitButton>
                    </div>
                  </div>
                </form>
              </Panel>
              {!shouldRun ? (
                <Panel eyebrow="Results" title="Ready to search">
                  <EmptyState
                    icon={<Database className="h-7 w-7" aria-hidden="true" />}
                    title={
                      mode === "officers"
                        ? "Enter an officer name to search"
                        : "Enter company criteria to list directors & PSCs"
                    }
                    description={
                      mode === "officers"
                        ? "Live mode is active — enter a director or secretary name above and submit to inspect their matching profiles and connected companies."
                        : "Search by company name, company number(s), SIC codes or individual residency to pull a paginated table of directors and persons with significant control."
                    }
                    action={
                      mode === "officers" ? (
                        <Link
                          href="/leads/directors?mode=officers&q=Whitfield"
                          className={buttonClassName({ variant: "secondary" })}
                        >
                          Example: Search “Whitfield”
                          <ArrowRight
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        </Link>
                      ) : (
                        <div className="flex flex-wrap justify-center gap-2">
                          <Link
                            href="/leads/directors?mode=companies&sicCodes=68100,68209"
                            className={buttonClassName({
                              variant: "secondary",
                            })}
                          >
                            Property SPVs (SIC 68100, 68209)
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </Link>
                          <Link
                            href="/leads/directors?mode=companies&sicCodes=68100,68209&residency=Non-UK"
                            className={buttonClassName({
                              variant: "secondary",
                            })}
                          >
                            Non-UK property SPV directors
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </Link>
                        </div>
                      )
                    }
                  />
                </Panel>
              ) : (
                <Suspense
                  key={resultsKey}
                  fallback={<DirectorsResultsSkeleton />}
                >
                  {ignoredSicCodes.length > 0 ? (
                    <div className="flex items-start gap-2 border border-[#FEDF89] bg-[#FFFAEB] px-4 py-2.5 text-[11.5px] leading-relaxed text-[#93370D]">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <p>
                        Ignored non-target SIC code(s):{" "}
                        <span className="font-mono">
                          {ignoredSicCodes.join(", ")}
                        </span>
                        . Director search is restricted to target property &amp;
                        development industries.
                      </p>
                    </div>
                  ) : null}
                  <DirectorsResultsSection
                    mode={mode}
                    q={q}
                    residency={residency}
                    sicCodes={sicCodes}
                    companyType={companyType}
                    status={status}
                    peopleStatus={peopleStatus}
                    peopleView={peopleView}
                    page={page}
                    rawPageSize={rawPageSize}
                    scanOffset={scanOffset}
                    source={source}
                    chargesOnly={chargesOnly}
                    runRequested={runRequested}
                    liveConfigured={liveConfigured}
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
