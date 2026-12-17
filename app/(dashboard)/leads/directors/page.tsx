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
import { getSavedLeadIdMap } from "@/lib/leads/store";
import type {
  CompanyStatusFilter,
  DirectorsSearchMode,
  PeopleStatusFilter,
  PeopleViewFilter,
} from "@/lib/leads/types";
import { buttonClassName } from "@/components/leads/button-styles";
import {
  OfficerDirectoryTable,
  PeopleDirectoryTable,
} from "@/components/leads/directors-search-results";
import { PaginationBar } from "@/components/leads/pagination-bar";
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

function resolveCompanyPageSize(value: string): 5 | 10 | 15 {
  const numeric = Number(value);
  if (numeric === 10 || numeric === 15) return numeric;
  return 5;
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
  const location = first(params.location).trim();
  const sicCodes = first(params.sicCodes).trim();
  const companyType = first(params.companyType).trim();
  const status = resolveCompanyStatus(first(params.status));
  const peopleStatus = resolvePeopleStatus(first(params.peopleStatus));
  const peopleView = resolvePeopleView(first(params.peopleView));
  const page = resolvePage(first(params.page));
  const liveConfigured = Boolean(process.env.COMPANIES_HOUSE_API_KEY?.trim());
  const defaultCompanyPageSize = liveConfigured ? "5" : "10";
  const pageSize =
    mode === "officers"
      ? resolveOfficerPageSize(first(params.pageSize))
      : resolveCompanyPageSize(first(params.pageSize) || defaultCompanyPageSize);

  const hasCompanyCriteria = Boolean(q || location || sicCodes || companyType);
  const shouldRun =
    mode === "officers"
      ? Boolean(q) || !liveConfigured
      : hasCompanyCriteria || !liveConfigured;

  const result = shouldRun
    ? mode === "officers"
      ? await searchDirectorsByOfficerName({
          q,
          page,
          pageSize,
        })
      : await searchDirectorsByCompanies({
          q,
          location,
          sicCodes,
          companyType,
          status,
          peopleStatus,
          peopleView,
          page,
          pageSize,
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
          q: q || undefined,
          location: location || undefined,
          sicCodes: sicCodes || undefined,
          companyType: companyType || undefined,
          status,
          peopleStatus,
          peopleView,
          pageSize: String(pageSize),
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
        description="Search across companies by name, number, SIC code or location, or search directly by officer name. Results return a paginated table of individuals — click any row to inspect all companies they are appointed to."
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

          <div className="flex items-start gap-2 border border-[#B9E0D9] bg-[#EDF7F5] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[#005249]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <p>
              {mode === "officers"
                ? "Searches Companies House's global officer index by person name and returns a paginated table of matching officers. Click any individual to view all connected companies and registered charges."
                : "Companies House stores Persons with Significant Control (PSCs) per company rather than in a global PSC index. Filter by company name, company number(s), SIC codes or location to list the matching directors and PSCs in a table — click any person to inspect all companies they are appointed to."}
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
                <label htmlFor="company-location" className={labelClass}>
                  Location
                </label>
                <input
                  id="company-location"
                  name="location"
                  type="text"
                  defaultValue={location}
                  className={inputClass}
                  placeholder="e.g. Manchester"
                />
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
                  {liveConfigured ? "Companies per page" : "Results per page"}
                </label>
                <select
                  id="company-pageSize"
                  name="pageSize"
                  defaultValue={String(pageSize)}
                  className={selectClass}
                >
                  <option value="5">
                    {liveConfigured ? "5 companies (~11 calls/page)" : "5 individuals per page"}
                  </option>
                  <option value="10">
                    {liveConfigured ? "10 companies (~21 calls/page)" : "10 individuals per page"}
                  </option>
                  <option value="15">
                    {liveConfigured ? "15 companies (~31 calls/page)" : "15 individuals per page"}
                  </option>
                </select>
              </div>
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
                : "Live mode is active — search by company name, company number(s), location, or SIC codes to pull a paginated table of directors and persons with significant control."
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
                    href="/leads/directors?mode=companies&sicCodes=41100&location=Manchester"
                    className={buttonClassName({ variant: "secondary" })}
                  >
                    Manchester developers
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
                <Pill tone={result.mode === "live" ? "positive" : "warning"}>
                  {result.mode === "live" ? "Live API" : "Demo data"}
                </Pill>
                {result.searchMode === "companies" ? (
                  <Pill tone="info" className="tabular-nums">
                    {result.paginationUnit === "individuals"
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
              <PaginationBar
                pagination={result.pagination}
                basePath="/leads/directors"
                queryParams={paginationQueryParams}
                compact
              />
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
                    : "Switch Directors & PSCs status to Active & historical, change Show back to Directors & PSCs, or broaden your company search filters."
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
