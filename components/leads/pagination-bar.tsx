import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PaginationMeta } from "@/lib/leads/types";
import { buttonClassName } from "./button-styles";
import { cn } from "@/lib/utils";

function buildPageHref(
  basePath: string,
  queryParams: Record<string, string | undefined>,
  targetPage: number,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(queryParams)) {
    if (key === "page") continue;
    if (value !== undefined && value !== "") {
      search.set(key, value);
    }
  }
  search.set("page", String(targetPage));
  const qs = search.toString();
  return qs ? `${basePath}?${qs}` : basePath;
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
}: {
  pagination: PaginationMeta;
  basePath: string;
  queryParams: Record<string, string | undefined>;
  itemNoun?: string;
  summaryPrefix?: string;
  compact?: boolean;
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
              href={buildPageHref(basePath, queryParams, page - 1)}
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
              href={buildPageHref(basePath, queryParams, page + 1)}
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
            href={buildPageHref(basePath, queryParams, page - 1)}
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
                href={buildPageHref(basePath, queryParams, token)}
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
            href={buildPageHref(basePath, queryParams, page + 1)}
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
