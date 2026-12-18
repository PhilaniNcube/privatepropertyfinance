import Link from "next/link";
import {
  CircleAlert,
  Info,
  Radar,
  SlidersHorizontal,
} from "lucide-react";
import { requireLeadUser } from "@/lib/leads/auth";
import {
  discoverLeads,
  discoveryFinanceLineLabel,
} from "@/lib/leads/discovery";
import { formatDateTimeUk } from "@/lib/leads/format";
import {
  playbookDefaultFilters,
  type LeadDiscoveryFilters,
} from "@/lib/leads/playbooks";
import { getLeadSettings, getSavedLeadIdMap } from "@/lib/leads/store";
import type { PlaybookId } from "@/lib/leads/types";
import { buttonClassName } from "@/components/leads/button-styles";
import { LeadDiscoveryCard } from "@/components/leads/lead-discovery-card";
import { PaginationBar } from "@/components/leads/pagination-bar";
import { EmptyState, Panel, Pill, Skeleton } from "@/components/leads/ui";

function paramOrClearedDefault(
  value: string | undefined,
  defaultValue: string | undefined,
): string | undefined {
  if (value !== undefined && value !== "") return value;
  if (defaultValue) return "";
  return undefined;
}

export async function DiscoverResultsSection({
  filters,
  playbookId,
}: {
  filters: LeadDiscoveryFilters;
  playbookId: PlaybookId;
}) {
  await requireLeadUser();
  const { settings } = await getLeadSettings();
  const result = await discoverLeads(filters, { settings });

  const savedIdByNumber = result.ok
    ? await getSavedLeadIdMap(
        result.candidates.map((candidate) => candidate.companyNumber),
      )
    : new Map<string, number>();

  if (!result.ok) {
    return (
      <div className="border border-[#FECDCA] bg-[#FEF3F2] px-5 py-4 text-[#B42318]">
        <div className="flex items-start gap-2.5">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="font-serif text-lg leading-tight">
              Companies House request failed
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
                href={`/leads/discover?playbook=${playbookId}`}
                className={buttonClassName({ variant: "secondary" })}
              >
                Reset filters
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const defaults = playbookDefaultFilters(playbookId);
  const paginationQueryParams: Record<string, string | undefined> = {
    playbook: playbookId,
    query: paramOrClearedDefault(filters.query, defaults.query),
    sicCodes: paramOrClearedDefault(filters.sicCodes, defaults.sicCodes),
    companyType: paramOrClearedDefault(
      filters.companyType,
      defaults.companyType,
    ),
    location: paramOrClearedDefault(filters.location, defaults.location),
    incorporatedFrom: paramOrClearedDefault(
      filters.incorporatedFrom,
      defaults.incorporatedFrom,
    ),
    incorporatedTo: paramOrClearedDefault(
      filters.incorporatedTo,
      defaults.incorporatedTo,
    ),
    financeLine: playbookId === "custom" ? result.financeLine : undefined,
    chargesFilter:
      filters.chargesFilter && filters.chargesFilter !== "all"
        ? filters.chargesFilter
        : defaults.chargesFilter && defaults.chargesFilter !== "all"
          ? "all"
          : undefined,
    limit: String(filters.limit ?? defaults.limit ?? 5),
  };

  const dualSearchSummaryPrefix =
    result.queries.length > 1
      ? `${result.candidates.length} qualified on this page · ${result.totalResults.toLocaleString("en-GB")} total matches across ${result.queries.length} searches`
      : undefined;

  return (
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
          <p className="mt-1 text-xs text-ink/55 tabular-nums">
            {result.totalResults.toLocaleString("en-GB")} matching compan
            {result.totalResults === 1 ? "y" : "ies"} found ·{" "}
            {result.candidates.length} qualified on page{" "}
            {result.pagination.page} of {result.pagination.totalPages} ·
            generated {formatDateTimeUk(result.fetchedAt)}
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
                    ? ` · ${query.totalResults.toLocaleString("en-GB")} match${query.totalResults === 1 ? "" : "es"}`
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
            {result.requestsUsed === 1 ? "" : "s"} this page
          </Pill>
          <Pill tone="neutral">
            {result.rateLimit.remaining} / {result.rateLimit.limit} window
            budget left
          </Pill>
          <PaginationBar
            pagination={result.pagination}
            basePath="/leads/discover"
            queryParams={paginationQueryParams}
            compact
            preserveEmptyValues
          />
        </div>
      </div>

      {result.notice ? (
        <div className="flex items-start gap-2 border border-[#FEDF89] bg-[#FFFAEB] px-4 py-2.5 text-[11.5px] leading-relaxed text-[#93370D]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <p>{result.notice}</p>
        </div>
      ) : null}

      {result.candidates.length === 0 ? (
        <>
          <Panel eyebrow="No results" title="No companies returned for these filters">
            <EmptyState
              icon={<Radar className="h-7 w-7" aria-hidden="true" />}
              title="Try widening the search"
              description="Remove the name keyword, broaden the SIC codes, extend the incorporation dates, or switch company type to Any. In live mode the register may simply have no new incorporations in this window."
            />
          </Panel>
          {result.pagination.totalPages > 1 ? (
            <PaginationBar
              pagination={result.pagination}
              basePath="/leads/discover"
              queryParams={paginationQueryParams}
              itemNoun="companies"
              summaryPrefix={dualSearchSummaryPrefix}
              preserveEmptyValues
            />
          ) : null}
        </>
      ) : (
        <>
          <div className="space-y-5">
            {result.candidates.map((candidate) => (
              <LeadDiscoveryCard
                key={candidate.companyNumber}
                candidate={candidate}
                savedLeadId={savedIdByNumber.get(candidate.companyNumber) ?? null}
              />
            ))}
          </div>
          <PaginationBar
            pagination={result.pagination}
            basePath="/leads/discover"
            queryParams={paginationQueryParams}
            itemNoun="companies"
            summaryPrefix={dualSearchSummaryPrefix}
            preserveEmptyValues
          />
        </>
      )}

      <div className="flex items-start gap-2 border border-line bg-white px-4 py-3 text-[11px] leading-relaxed text-ink/50">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ppf-mid" aria-hidden="true" />
        <p>
          Companies House never returns email addresses, phone numbers or
          websites. Use the outreach brief for context, then enrich the named
          decision makers in your approved B2B tool. Record a lawful basis,
          honour opt-outs immediately and avoid contacting individuals who have
          asked not to be marketed to. Lead scores and shared-office flags are
          calculated per page of qualified companies.
        </p>
      </div>
    </section>
  );
}

export function DiscoverResultsSkeleton({ count = 3 }: { count?: number }) {
  const cardCount = Math.max(2, Math.min(4, count));
  return (
    <section className="space-y-4">
      <div className="border border-line bg-white px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-3.5 w-72" />
            <Skeleton className="h-3 w-80" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-5 w-28 rounded-full" />
            <Skeleton className="h-5 w-36 rounded-full" />
          </div>
        </div>
      </div>

      <div className="space-y-5">
        {Array.from({ length: cardCount }).map((_, index) => (
          <div
            key={index}
            className="border border-line bg-white p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="space-y-2">
                  <Skeleton className="h-5 w-64" />
                  <Skeleton className="h-3 w-48" />
                </div>
              </div>
              <Skeleton className="h-8 w-36" />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
            <Skeleton className="h-12 w-full" />
          </div>
        ))}
      </div>
    </section>
  );
}

export function DiscoverFormFallback() {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-8 w-32" />
        ))}
      </div>
      <Panel eyebrow="Search builder" title="Loading playbook…">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <Skeleton key={index} className="h-14 w-full" />
          ))}
        </div>
      </Panel>
    </div>
  );
}
