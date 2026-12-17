import Link from "next/link";
import {
  ArrowRight,
  CircleAlert,
  Info,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { requireLeadUser } from "@/lib/leads/auth";
import {
  searchDirectorsByCompanies,
  searchDirectorsByOfficerName,
} from "@/lib/leads/directors-search";
import { formatDateTimeUk } from "@/lib/leads/format";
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
import { EmptyState, Panel, Pill, Skeleton } from "@/components/leads/ui";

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

export async function DirectorsIndexBanner({
  mode,
  liveConfigured,
}: {
  mode: DirectorsSearchMode;
  liveConfigured: boolean;
}) {
  if (mode !== "companies" || !liveConfigured) return null;

  await requireLeadUser();
  const indexStatus = await getPscIndexStatus();

  if (indexStatus.hasRows) {
    return (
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
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border border-[#FEDF89] bg-[#FFFAEB] px-4 py-2.5 text-[12px] text-[#93370D] sm:px-5">
      <p className="leading-relaxed">
        <span className="font-semibold">
          Turso PSC Directory not populated yet.
        </span>{" "}
        Searches currently query the live Companies House API directly. Run{" "}
        <code className="rounded bg-white/60 px-1 py-0.5 text-[11px]">
          pnpm sync:psc
        </code>{" "}
        or the weekly GitHub Action to enable instant multi-filter searches
        across all non-UK and UK property/development PSCs.
      </p>
      <Link
        href="/leads/settings"
        className="shrink-0 text-xs font-semibold underline decoration-current/40 underline-offset-4 hover:decoration-current"
      >
        Setup instructions
      </Link>
    </div>
  );
}

export function DirectorsIndexBannerSkeleton() {
  return (
    <div className="flex items-center justify-between gap-3 border border-line bg-white px-4 py-2.5 sm:px-5">
      <Skeleton className="h-4 w-96 max-w-full" />
      <Skeleton className="h-4 w-20 shrink-0" />
    </div>
  );
}

export async function DirectorsResultsSection({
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
  runRequested,
  liveConfigured,
}: {
  mode: DirectorsSearchMode;
  q: string;
  residency: string;
  sicCodes: string;
  companyType: string;
  status: CompanyStatusFilter;
  peopleStatus: PeopleStatusFilter;
  peopleView: PeopleViewFilter;
  page: number;
  rawPageSize: string;
  scanOffset: number;
  source: DirectorsDataSource;
  runRequested: boolean;
  liveConfigured: boolean;
}) {
  await requireLeadUser();
  const indexStatus =
    mode === "companies" && liveConfigured ? await getPscIndexStatus() : null;

  const useTursoIndex =
    liveConfigured &&
    mode === "companies" &&
    (source === "index" ||
      (source === "auto" &&
        Boolean(indexStatus?.hasRows) &&
        peopleView !== "officers" &&
        peopleStatus === "active"));

  const defaultCompanyPageSize = useTursoIndex
    ? "15"
    : liveConfigured
      ? "5"
      : "10";
  const pageSize =
    mode === "officers"
      ? resolveOfficerPageSize(rawPageSize)
      : resolveCompanyPageSize(rawPageSize || defaultCompanyPageSize, useTursoIndex);

  const result =
    mode === "officers"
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
          });

  if (!result.ok) {
    return (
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
    );
  }

  const companyNumbersForSaveLookup =
    result.searchMode === "companies"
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
    result.searchMode === "companies" &&
    result.paginationUnit === "companies" &&
    result.pagination.totalResults > 0
      ? `${result.people.length} individual${result.people.length === 1 ? "" : "s"} from companies ${(result.pagination.startIndex + 1).toLocaleString("en-GB")}–${Math.min(result.pagination.startIndex + result.pagination.pageSize, result.pagination.reachableResults).toLocaleString("en-GB")} of ${result.pagination.totalResults.toLocaleString("en-GB")}`
      : undefined;

  return (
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
                {result.pagination.totalResults.toLocaleString("en-GB")} match
                {result.pagination.totalResults === 1 ? "" : "es"}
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

      {result.searchMode === "companies" && result.failedCompanies.length > 0 ? (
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
            result.searchMode === "officers" ? "officers" : result.paginationUnit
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
          websites. Use the company and officer records to identify decision
          makers, then enrich via your approved B2B tool, record a lawful basis,
          and honour opt-outs immediately.
        </p>
      </div>
    </section>
  );
}

export function DirectorsResultsSkeleton() {
  return (
    <section className="space-y-4">
      <div className="border border-line bg-white px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-3.5 w-80" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-5 w-28 rounded-full" />
            <Skeleton className="h-5 w-32 rounded-full" />
          </div>
        </div>
      </div>

      <div className="overflow-hidden border border-line bg-white">
        <div className="divide-y divide-line">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-5"
            >
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-3 w-28" />
              </div>
              <Skeleton className="h-5 w-24 rounded-full" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-52" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-5 w-24 rounded-full" />
              <Skeleton className="h-7 w-24" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function DirectorsFormFallback() {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-8 w-36" />
      </div>
      <Panel
        eyebrow="Search register"
        title="Loading directory filters…"
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <Skeleton key={index} className="h-14 w-full" />
          ))}
        </div>
      </Panel>
    </div>
  );
}
