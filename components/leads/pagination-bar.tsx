import Link from "next/link";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import type { PaginationMeta, ScanPaginationMeta } from "@/lib/leads/types";
import { buttonClassName } from "./button-styles";
import { cn } from "@/lib/utils";

function buildQueryHref(
  basePath: string,
  queryParams: Record<string, string | undefined>,
  overrides: Record<string, string | undefined>,
  omitKeys: string[] = [],
  preserveEmptyValues = false,
): string {
  const search = new URLSearchParams();
  const omit = new Set(omitKeys);
  for (const [key, value] of Object.entries(queryParams)) {
    if (omit.has(key) || key in overrides) continue;
    if (value !== undefined && (preserveEmptyValues || value !== "")) {
      search.set(key, value);
    }
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined && (preserveEmptyValues || value !== "")) {
      search.set(key, value);
    }
  }
  const qs = search.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function buildPageHref(
  basePath: string,
  queryParams: Record<string, string | undefined>,
  targetPage: number,
  preserveEmptyValues = false,
): string {
  return buildQueryHref(
    basePath,
    queryParams,
    { page: String(targetPage) },
    ["scanOffset"],
    preserveEmptyValues,
  );
}

export function buildScanOffsetHref(
  basePath: string,
  queryParams: Record<string, string | undefined>,
  scanOffset: number,
): string {
  return buildQueryHref(
    basePath,
    queryParams,
    { scanOffset: scanOffset > 0 ? String(scanOffset) : undefined },
    ["page"],
  );
}

function getPageTokens(
  currentPage: number,
  totalPages: number,
): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, totalPages]);
  for (let p = currentPage - 1; p <= currentPage + 1; p += 1) {
    if (p > 1 && p < totalPages) {
      pages.add(p);
    }
  }

  const sorted = Array.from(pages).sort((a, b) => a - b);
  const tokens: Array<number | "ellipsis"> = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const current = sorted[i];
    const prev = sorted[i - 1];
    if (prev !== undefined && current - prev > 1) {
      tokens.push("ellipsis");
    }
    tokens.push(current);
  }
  return tokens;
}

export function PaginationBar({
  pagination,
  basePath,
  queryParams,
  itemNoun = "results",
  summaryPrefix,
  compact = false,
  prefetchNext = false,
  preserveEmptyValues = false,
}: {
  pagination: PaginationMeta;
  basePath: string;
  queryParams: Record<string, string | undefined>;
  itemNoun?: string;
  summaryPrefix?: string;
  compact?: boolean;
  prefetchNext?: boolean;
  preserveEmptyValues?: boolean;
}) {
  const {
    page,
    pageSize,
    totalResults,
    reachableResults,
    totalPages,
    startIndex,
    hasPreviousPage,
    hasNextPage,
    isCapped,
  } = pagination;

  if (totalResults === 0) return null;

  const rangeStart = startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, reachableResults);

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-medium text-ink/60 tabular-nums">
          Page {page} of {totalPages}
          {isCapped ? " (capped)" : ""}
        </span>
        <div className="flex items-center gap-1">
          {hasPreviousPage ? (
            <Link
              href={buildPageHref(
                basePath,
                queryParams,
                page - 1,
                preserveEmptyValues,
              )}
              prefetch={false}
              className={buttonClassName({ variant: "secondary", size: "sm" })}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Prev
            </Link>
          ) : (
            <span
              className={cn(
                buttonClassName({ variant: "secondary", size: "sm" }),
                "pointer-events-none opacity-45",
              )}
              aria-disabled="true"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Prev
            </span>
          )}
          {hasNextPage ? (
            <Link
              href={buildPageHref(
                basePath,
                queryParams,
                page + 1,
                preserveEmptyValues,
              )}
              prefetch={prefetchNext ? true : false}
              className={buttonClassName({ variant: "secondary", size: "sm" })}
              aria-label="Next page"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : (
            <span
              className={cn(
                buttonClassName({ variant: "secondary", size: "sm" }),
                "pointer-events-none opacity-45",
              )}
              aria-disabled="true"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}
        </div>
      </div>
    );
  }

  const tokens = getPageTokens(page, totalPages);

  return (
    <nav
      aria-label="Search results pagination"
      className="flex flex-wrap items-center justify-between gap-3 border border-line bg-white px-4 py-3 sm:px-5"
    >
      <p className="text-xs text-ink/65 tabular-nums">
        {summaryPrefix ? (
          <>
            {summaryPrefix}
            {isCapped
              ? ` (browsing first ${reachableResults.toLocaleString("en-GB")})`
              : ""}
          </>
        ) : (
          <>
            Showing{" "}
            <span className="font-semibold text-ppf-green">
              {rangeStart.toLocaleString("en-GB")}–
              {rangeEnd.toLocaleString("en-GB")}
            </span>{" "}
            of{" "}
            <span className="font-semibold text-ppf-green">
              {totalResults.toLocaleString("en-GB")}
            </span>{" "}
            {itemNoun}
            {isCapped
              ? ` (browsing first ${reachableResults.toLocaleString("en-GB")})`
              : ""}
          </>
        )}
        {" · "}Page {page} of {totalPages}
      </p>

      <div className="flex flex-wrap items-center gap-1.5">
        {hasPreviousPage ? (
          <Link
            href={buildPageHref(
              basePath,
              queryParams,
              page - 1,
              preserveEmptyValues,
            )}
            prefetch={false}
            className={buttonClassName({ variant: "secondary", size: "sm" })}
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Previous
          </Link>
        ) : (
          <span
            className={cn(
              buttonClassName({ variant: "secondary", size: "sm" }),
              "pointer-events-none opacity-45",
            )}
            aria-disabled="true"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Previous
          </span>
        )}

        <div className="flex flex-wrap items-center gap-1">
          {tokens.map((token, idx) =>
            token === "ellipsis" ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-1.5 text-xs text-ink/45"
                aria-hidden="true"
              >
                …
              </span>
            ) : (
              <Link
                key={token}
                href={buildPageHref(
                  basePath,
                  queryParams,
                  token,
                  preserveEmptyValues,
                )}
                prefetch={prefetchNext && token === page + 1 ? true : false}
                aria-current={token === page ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 min-w-[2rem] items-center justify-center rounded-[3px] px-2 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ppf-mid/40",
                  token === page
                    ? "border border-ppf-green bg-ppf-green text-white"
                    : "border border-line bg-white text-ppf-green hover:border-ppf-green/40 hover:bg-ppf-wash",
                )}
              >
                {token}
              </Link>
            ),
          )}
        </div>

        {hasNextPage ? (
          <Link
            href={buildPageHref(
              basePath,
              queryParams,
              page + 1,
              preserveEmptyValues,
            )}
            prefetch={prefetchNext ? true : false}
            className={buttonClassName({ variant: "secondary", size: "sm" })}
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : (
          <span
            className={cn(
              buttonClassName({ variant: "secondary", size: "sm" }),
              "pointer-events-none opacity-45",
            )}
            aria-disabled="true"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        )}
      </div>
    </nav>
  );
}

export function ScanPaginationBar({
  scan,
  basePath,
  queryParams,
  compact = false,
  prefetchNext = false,
}: {
  scan: ScanPaginationMeta;
  basePath: string;
  queryParams: Record<string, string | undefined>;
  compact?: boolean;
  prefetchNext?: boolean;
}) {
  const {
    scannedFrom,
    scannedTo,
    companiesScanned,
    totalCandidateCompanies,
    reachableCandidateCompanies,
    nextScanOffset,
    hasPreviousBatch,
    hasMoreToScan,
    matchedCount,
    isCapped,
  } = scan;

  if (companiesScanned === 0 && !hasPreviousBatch) return null;

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-medium text-ink/60 tabular-nums">
          {companiesScanned > 0
            ? `Scanned ${scannedFrom.toLocaleString("en-GB")}–${scannedTo.toLocaleString("en-GB")}`
            : "0 scanned"}
        </span>
        <div className="flex items-center gap-1">
          {hasPreviousBatch ? (
            <Link
              href={buildScanOffsetHref(basePath, queryParams, 0)}
              prefetch={false}
              className={buttonClassName({ variant: "secondary", size: "sm" })}
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Start
            </Link>
          ) : null}
          {hasMoreToScan && nextScanOffset !== null ? (
            <Link
              href={buildScanOffsetHref(basePath, queryParams, nextScanOffset)}
              prefetch={prefetchNext ? true : false}
              className={buttonClassName({ variant: "secondary", size: "sm" })}
            >
              Next batch
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <nav
      aria-label="Residency scan batch navigation"
      className="flex flex-wrap items-center justify-between gap-3 border border-line bg-white px-4 py-3 sm:px-5"
    >
      <p className="text-xs text-ink/65 tabular-nums">
        Found{" "}
        <span className="font-semibold text-ppf-green">
          {matchedCount.toLocaleString("en-GB")}
        </span>{" "}
        matching individual{matchedCount === 1 ? "" : "s"} in companies{" "}
        <span className="font-semibold text-ppf-green">
          {scannedFrom.toLocaleString("en-GB")}–
          {scannedTo.toLocaleString("en-GB")}
        </span>{" "}
        of{" "}
        <span className="font-semibold text-ppf-green">
          {totalCandidateCompanies.toLocaleString("en-GB")}
        </span>
        {isCapped
          ? ` (scan limit ${reachableCandidateCompanies.toLocaleString("en-GB")})`
          : ""}
      </p>

      <div className="flex flex-wrap items-center gap-1.5">
        {hasPreviousBatch ? (
          <Link
            href={buildScanOffsetHref(basePath, queryParams, 0)}
            prefetch={false}
            className={buttonClassName({ variant: "secondary", size: "sm" })}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Back to start
          </Link>
        ) : null}
        {hasMoreToScan && nextScanOffset !== null ? (
          <Link
            href={buildScanOffsetHref(basePath, queryParams, nextScanOffset)}
            prefetch={prefetchNext ? true : false}
            className={buttonClassName({ variant: "secondary", size: "sm" })}
          >
            Scan next batch
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : (
          <span
            className={cn(
              buttonClassName({ variant: "secondary", size: "sm" }),
              "pointer-events-none opacity-45",
            )}
            aria-disabled="true"
          >
            End of scan results
          </span>
        )}
      </div>
    </nav>
  );
}
