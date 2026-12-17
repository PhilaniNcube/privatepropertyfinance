import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CircleAlert,
  Database,
  Info,
  Radar,
  Search,
  SlidersHorizontal,
  Timer,
  UserRound,
  Users,
} from "lucide-react";
import { requireLeadUser } from "@/lib/leads/auth";
import {
  searchDirectorsByCompanies,
  searchDirectorsByOfficerName,
} from "@/lib/leads/directors-search";
import { formatDateTimeUk } from "@/lib/leads/format";
import { COMPANY_TYPE_OPTIONS } from "@/lib/leads/playbooks";
import { getPscIndexStatus } from "@/lib/leads/psc-index-db";
import { searchPscDirectoryInTurso } from "@/lib/leads/psc-index-query";
import { getSavedLeadIdMap } from "@/lib/leads/store";
import type {
  CompanyStatusFilter,
  DirectorsDataSource,
  DirectorsSearchMode,
  PeopleStatusFilter,
  PeopleViewFilter,
} from "@/lib/leads/types";
import { buttonClassName } from "@/components/leads/button-styles";
import {
  OfficerDirectoryTable,
  PeopleDirectoryTable,
} from "@/components/leads/directors-search-results";
import {
  buildScanOffsetHref,
  PaginationBar,
  ScanPaginationBar,
} from "@/components/leads/pagination-bar";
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

function resolveCompanyPageSize(value: string, allowExtended: boolean): number {
  const numeric = Number(value);
  if (allowExtended && (numeric === 25 || numeric === 50)) return numeric;
  if (numeric === 10 || numeric === 15) return numeric;
  return allowExtended ? 15 : 5;
}

function resolveOfficerPageSize(value: string): 5 | 10 | 20 {
  const numeric = Number(value);
  if (numeric === 5 || numeric === 20) return numeric;
  return 10;
}

export default async function DirectorsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireLeadUser();
  const params = await searchParams;

  const mode = resolveMode(first(params.mode));
  const q = first(params.q).trim();
  const residency = (first(params.residency) || first(params.location)).trim();
  const sicCodes = first(params.sicCodes).trim();
  const companyType = first(params.companyType).trim();
  const status = resolveCompanyStatus(first(params.status));
  const peopleStatus = resolvePeopleStatus(first(params.peopleStatus));
  const peopleView = resolvePeopleView(first(params.peopleView));
  const page = resolvePage(first(params.page));
  const scanOffset = resolveScanOffset(first(params.scanOffset));
  const source = resolveDataSource(first(params.source));
  const runRequested = first(params.run) === "1";
  const liveConfigured = Boolean(process.env.COMPANIES_HOUSE_API_KEY?.trim());
  const indexStatus = await getPscIndexStatus();

  const useTursoIndex =
    liveConfigured &&
    mode === "companies" &&
    (source === "index" ||
      (source === "auto" &&
        indexStatus.hasRows &&
        peopleView !== "officers" &&
        peopleStatus === "active"));

  const defaultCompanyPageSize = useTursoIndex
    ? "15"
    : liveConfigured
      ? "5"
      : "10";
  const pageSize =
    mode === "officers"
      ? resolveOfficerPageSize(first(params.pageSize))
      : resolveCompanyPageSize(
          first(params.pageSize) || defaultCompanyPageSize,
          useTursoIndex,
        );

  const hasCompanyCriteria = Boolean(
    q || residency || sicCodes || companyType,
  );
  const shouldRun =
    mode === "officers"
      ? Boolean(q) || !liveConfigured
      : hasCompanyCriteria ||
        runRequested ||
        Boolean(params.page) ||
        Boolean(params.scanOffset) ||
        !liveConfigured;

  const result = shouldRun
    ? mode === "officers"
      ? await searchDirectorsByOfficerName({
          q,
          page,
          pageSize,
        })
      : useTursoIndex
        ? await searchPscDirectoryInTurso({
            q,
            residency,
            sicCodes,
            companyType,
            status,
            page,
            pageSize,
          })
        : await searchDirectorsByCompanies({
            q,
            residency,
            sicCodes,
            companyType,
            status,
            peopleStatus,
            peopleView,
            page,
            pageSize,
            scanOffset,
          })
    : null;

  const companyNumbersForSaveLookup =
    result && result.ok && result.searchMode === "companies"
      ? Array.from(
          new Set(
            result.people.flatMap((person) =>
              person.companies.map((company) => company.companyNumber),
            ),
          ),
        )
      : [];

  const savedIdByNumber = companyNumbersForSaveLookup.length
    ? await getSavedLeadIdMap(companyNumbersForSaveLookup)
    : new Map<string, number>();

  const savedIdRecord: Record<string, number> =
    Object.fromEntries(savedIdByNumber);

  const paginationQueryParams: Record<string, string | undefined> =
    mode === "officers"
      ? {
          mode: "officers",
          q: q || undefined,
          pageSize: String(pageSize),
        }
      : {
          mode: "companies",
          source: source !== "auto" ? source : undefined,
          q: q || undefined,
          residency: residency || undefined,
          sicCodes: sicCodes || undefined,
          companyType: companyType || undefined,
          status,
          peopleStatus,
          peopleView,
          pageSize: String(pageSize),
          run: runRequested ? "1" : undefined,
        };

  const companyBatchSummaryPrefix =
    result &&
    result.ok &&
    result.searchMode === "companies" &&
    result.paginationUnit === "companies" &&
    result.pagination.totalResults > 0
      ? `${result.people.length} individual${result.people.length === 1 ? "" : "s"} from companies ${(result.pagination.startIndex + 1).toLocaleString("en-GB")}–${Math.min(result.pagination.startIndex + result.pagination.pageSize, result.pagination.reachableResults).toLocaleString("en-GB")} of ${result.pagination.totalResults.toLocaleString("en-GB")}`
      : undefined;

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
        indexStatus.hasRows ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[#ABEFC6] bg-[#ECFDF3] px-4 py-2.5 text-[12px] text-[#067647] sm:px-5">
            <p className="leading-relaxed">
              <span className="font-semibold">Turso PSC Directory ready:</span>{" "}
              {indexStatus.totalPscs > 0
                ? `${indexStatus.totalPscs.toLocaleString("en-GB")} active PSCs indexed (${indexStatus.nonUkPscs.toLocaleString("en-GB")} non-UK across all sectors · ${indexStatus.ukPscs.toLocaleString("en-GB")} UK property/development SIC)`
                : "Active non-UK and UK property/development PSCs indexed for instant SQL search"}
              {indexStatus.latestRun?.completedAt
                ? ` · updated ${formatDateTimeUk(indexStatus.latestRun.completedAt)}`
                : ""}
              .
            </p>
            <Link
              href="/leads/settings"
              className="shrink-0 text-xs font-semibold underline decoration-current/40 underline-offset-4 hover:decoration-current"
            >
              Sync details
            </Link>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[#FEDF89] bg-[#FFFAEB] px-4 py-2.5 text-[12px] text-[#93370D] sm:px-5">
            <p className="leading-relaxed">
              <span className="font-semibold">
                Turso PSC Directory not populated yet.
              </span>{" "}
              Searches currently query the live Companies House API directly.
              Run{" "}
              <code className="rounded bg-white/60 px-1 py-0.5 text-[11px]">
                pnpm sync:psc
              </code>{" "}
              or the weekly GitHub Action to enable instant multi-filter
              searches across all non-UK and UK property/development PSCs.
            </p>
            <Link
              href="/leads/settings"
              className="shrink-0 text-xs font-semibold underline decoration-current/40 underline-offset-4 hover:decoration-current"
            >
              Setup instructions
            </Link>
          </div>
        )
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
        <form method="get" action="/leads/directors" className="space-y-5">
          <input type="hidden" name="mode" value={mode} />
          <input type="hidden" name="run" value="1" />

          <div className="flex items-start gap-2 border border-[#B9E0D9] bg-[#EDF7F5] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[#005249]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <p>
              {mode === "officers"
                ? "Searches Companies House's global officer index by person name and returns a paginated table of matching officers. Click any individual to view all connected companies and registered charges."
                : "Companies House stores Persons with Significant Control (PSCs) per company rather than in a global PSC index. Filter by company name, company number(s), SIC codes, company type or person residency (e.g. UAE, Hong Kong, Non-UK) to list the matching directors and PSCs in a table — click any person to inspect all companies they are appointed to."}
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
                  defaultValue={String(pageSize)}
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
                <label htmlFor="company-residency" className={labelClass}>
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
                <label htmlFor="company-sicCodes" className={labelClass}>
                  SIC codes (comma separated)
                </label>
                <input
                  id="company-sicCodes"
                  name="sicCodes"
                  type="text"
                  defaultValue={sicCodes}
                  className={inputClass}
                  placeholder="e.g. 68100,68209"
                />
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
                  <option value="all">Active &amp; historical (resigned/ceased)</option>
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
                  <option value="officers">Directors &amp; officers only</option>
                  <option value="pscs">PSCs only</option>
                </select>
              </div>
              <div>
                <label htmlFor="company-pageSize" className={labelClass}>
                  {useTursoIndex || !liveConfigured
                    ? "Results per page"
                    : "Companies per page"}
                </label>
                <select
                  id="company-pageSize"
                  name="pageSize"
                  defaultValue={String(pageSize)}
                  className={selectClass}
                >
                  <option value="5">
                    {useTursoIndex || !liveConfigured
                      ? "5 individuals per page"
                      : "5 companies (~11 calls/page)"}
                  </option>
                  <option value="10">
                    {useTursoIndex || !liveConfigured
                      ? "10 individuals per page"
                      : "10 companies (~21 calls/page)"}
                  </option>
                  <option value="15">
                    {useTursoIndex || !liveConfigured
                      ? "15 individuals per page"
                      : "15 companies (~31 calls/page)"}
                  </option>
                  {useTursoIndex ? (
                    <>
                      <option value="25">25 individuals per page</option>
                      <option value="50">50 individuals per page</option>
                    </>
                  ) : null}
                </select>
              </div>
              {liveConfigured ? (
                <div>
                  <label htmlFor="company-source" className={labelClass}>
                    Data source
                  </label>
                  <select
                    id="company-source"
                    name="source"
                    defaultValue={source}
                    className={selectClass}
                  >
                    <option value="auto">
                      Auto ({indexStatus.hasRows ? "Turso PSC Index" : "Live API"})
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
              Companies House REST limit: 600 requests per 5 minutes. Pagination
              fetches only the current page slice.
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

      {!result ? (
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
                : "Live mode is active — search by company name, company number(s), SIC codes or individual residency to pull a paginated table of directors and persons with significant control."
            }
            action={
              mode === "officers" ? (
                <Link
                  href="/leads/directors?mode=officers&q=Whitfield"
                  className={buttonClassName({ variant: "secondary" })}
                >
                  Example: Search “Whitfield”
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : (
                <div className="flex flex-wrap justify-center gap-2">
                  <Link
                    href="/leads/directors?mode=companies&sicCodes=68100,68209"
                    className={buttonClassName({ variant: "secondary" })}
                  >
                    Property SPVs (SIC 68100, 68209)
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/leads/directors?mode=companies&sicCodes=68100,68209&residency=Non-UK"
                    className={buttonClassName({ variant: "secondary" })}
                  >
                    Non-UK property SPV directors
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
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
                Companies House search failed
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed">{result.error}</p>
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
                  href={`/leads/directors?mode=${mode}`}
                  className={buttonClassName({ variant: "secondary" })}
                >
                  Reset search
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
                  {result.searchMode === "officers"
                    ? "Officers directory"
                    : "Directors & PSCs directory"}
                </h2>
                <Pill
                  tone={
                    result.searchMode === "companies" &&
                    result.queryKind === "turso-index"
                      ? "positive"
                      : result.mode === "live"
                        ? "positive"
                        : "warning"
                  }
                >
                  {result.searchMode === "companies" &&
                  result.queryKind === "turso-index"
                    ? "Turso PSC Index"
                    : result.mode === "live"
                      ? "Live API"
                      : "Demo data"}
                </Pill>
                {result.searchMode === "companies" ? (
                  <Pill tone="info" className="tabular-nums">
                    {result.paginationUnit === "scan" && result.scan
                      ? `${result.people.length} matching individual${result.people.length === 1 ? "" : "s"} found${result.scan.companiesScanned > 0 ? ` · scanned companies ${result.scan.scannedFrom.toLocaleString("en-GB")}–${result.scan.scannedTo.toLocaleString("en-GB")}` : ""}`
                      : result.paginationUnit === "individuals"
                        ? `${result.pagination.totalResults.toLocaleString("en-GB")} individual${result.pagination.totalResults === 1 ? "" : "s"}`
                        : `${result.people.length} individual${result.people.length === 1 ? "" : "s"} on this page · ${result.pagination.totalResults.toLocaleString("en-GB")} matching compan${result.pagination.totalResults === 1 ? "y" : "ies"}`}
                  </Pill>
                ) : (
                  <Pill tone="info" className="tabular-nums">
                    {result.pagination.totalResults.toLocaleString("en-GB")}{" "}
                    match{result.pagination.totalResults === 1 ? "" : "es"}
                  </Pill>
                )}
              </div>
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink/55">
                <SlidersHorizontal
                  className="h-3.5 w-3.5 shrink-0 text-ppf-mid"
                  aria-hidden="true"
                />
                <span>
                  {result.queryDescription} · generated{" "}
                  {formatDateTimeUk(result.fetchedAt)} · Click any individual to
                  view their appointed companies and registered charges.
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink/55">
              <Pill tone="neutral">
                {result.requestsUsed} API call
                {result.requestsUsed === 1 ? "" : "s"} this page
              </Pill>
              <Pill tone="neutral">
                {result.rateLimit.remaining} / {result.rateLimit.limit} window
                budget left
              </Pill>
              {result.searchMode === "companies" &&
              result.paginationUnit === "scan" &&
              result.scan ? (
                <ScanPaginationBar
                  scan={result.scan}
                  basePath="/leads/directors"
                  queryParams={paginationQueryParams}
                  compact
                />
              ) : (
                <PaginationBar
                  pagination={result.pagination}
                  basePath="/leads/directors"
                  queryParams={paginationQueryParams}
                  compact
                />
              )}
            </div>
          </div>

          {result.notice ? (
            <div className="flex items-start gap-2 border border-[#FEDF89] bg-[#FFFAEB] px-4 py-2.5 text-[11.5px] leading-relaxed text-[#93370D]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <p>{result.notice}</p>
            </div>
          ) : null}

          {result.searchMode === "companies" &&
          result.failedCompanies.length > 0 ? (
            <div className="flex items-start gap-2 border border-[#FEDF89] bg-[#FFFAEB] px-4 py-2.5 text-[11.5px] leading-relaxed text-[#93370D]">
              <CircleAlert
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <p>
                Could not load officers/PSCs for{" "}
                {result.failedCompanies
                  .map((c) => `${c.companyNumber} (${c.reason})`)
                  .join("; ")}
                .
              </p>
            </div>
          ) : null}

          {(result.searchMode === "officers"
            ? result.items.length === 0
            : result.people.length === 0) ? (
            <Panel
              eyebrow="No results"
              title={
                result.searchMode === "officers"
                  ? "No officers matched that name"
                  : "No directors or PSCs returned for these filters"
              }
            >
              <EmptyState
                icon={<Users className="h-7 w-7" aria-hidden="true" />}
                title="Try broadening your query"
                description={
                  result.searchMode === "officers"
                    ? "Check the spelling or search by surname only."
                    : result.searchMode === "companies" &&
                        result.paginationUnit === "scan" &&
                        result.scan
                      ? result.scan.companiesScanned > 0
                        ? `Scanned companies ${result.scan.scannedFrom.toLocaleString("en-GB")}–${result.scan.scannedTo.toLocaleString("en-GB")} and found no directors or PSCs matching residency “${residency}”.`
                        : `No candidate companies were returned to scan for residency “${residency}”. Pair Residency with SIC codes (e.g. 68100,68209) or company numbers.`
                      : "Switch Directors & PSCs status to Active & historical, change Show back to Directors & PSCs, or broaden your company search filters."
                }
                action={
                  result.searchMode === "companies" &&
                  result.paginationUnit === "scan" &&
                  result.scan?.hasMoreToScan &&
                  result.scan.nextScanOffset !== null ? (
                    <Link
                      href={buildScanOffsetHref(
                        "/leads/directors",
                        paginationQueryParams,
                        result.scan.nextScanOffset,
                      )}
                      className={buttonClassName({ variant: "secondary" })}
                    >
                      Scan next batch
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  ) : undefined
                }
              />
            </Panel>
          ) : result.searchMode === "officers" ? (
            <OfficerDirectoryTable items={result.items} />
          ) : (
            <PeopleDirectoryTable
              people={result.people}
              savedIdByNumber={savedIdRecord}
            />
          )}

          {result.searchMode === "companies" &&
          result.paginationUnit === "scan" &&
          result.scan ? (
            <ScanPaginationBar
              scan={result.scan}
              basePath="/leads/directors"
              queryParams={paginationQueryParams}
            />
          ) : (
            <PaginationBar
              pagination={result.pagination}
              basePath="/leads/directors"
              queryParams={paginationQueryParams}
              itemNoun={
                result.searchMode === "officers"
                  ? "officers"
                  : result.paginationUnit
              }
              summaryPrefix={companyBatchSummaryPrefix}
            />
          )}

          <div className="flex items-start gap-2 border border-line bg-white px-4 py-3 text-[11px] leading-relaxed text-ink/50">
            <Info
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ppf-mid"
              aria-hidden="true"
            />
            <p>
              Companies House never returns email addresses, phone numbers or
              websites. Use the company and officer records to identify
              decision makers, then enrich via your approved B2B tool, record a
              lawful basis, and honour opt-outs immediately.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
