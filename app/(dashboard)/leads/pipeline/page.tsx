import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Download, Radar, Search } from "lucide-react";
import { FINANCE_LINE_LABELS } from "@/lib/leads/format";
import type { FinanceLine, LeadPriority } from "@/lib/leads/types";
import { buttonClassName } from "@/components/leads/button-styles";
import {
  PipelineBoardSection,
  PipelineBoardSkeleton,
  PipelineFilterFallback,
} from "@/components/leads/sections/pipeline-sections";
import { SubmitButton } from "@/components/leads/submit-button";
import {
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
  title: "Pipeline",
};

type SearchParams = Record<string, string | string[] | undefined>;

const FINANCE_LINES: FinanceLine[] = [
  "commercial-mortgages",
  "bridging-loans",
  "development-finance",
  "foreign-national-buy-to-let-mortgages",
];

const PRIORITIES: LeadPriority[] = ["hot", "warm", "cold"];

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default function PipelinePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Saved pipeline"
        title="Work the leads worth calling."
        description="Save qualified companies from Discover and move them through stages, add notes, copy outreach briefs and keep the audit trail in one place."
        actions={
          <>
            <a
              href="/leads/export"
              className={buttonClassName({ variant: "secondary" })}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </a>
            <Link href="/leads/discover" className={buttonClassName()}>
              <Radar className="h-3.5 w-3.5" aria-hidden="true" />
              Find more leads
            </Link>
          </>
        }
      />

      <Suspense fallback={<PipelineFilterFallback />}>
        {searchParams.then((params) => {
          const q = first(params.q).trim();
          const financeLineParam = first(params.financeLine);
          const priorityParam = first(params.priority);
          const hasFilters = Boolean(q || financeLineParam || priorityParam);
          const filterKey = JSON.stringify({
            q,
            financeLineParam,
            priorityParam,
          });

          return (
            <>
              <Panel bodyClassName="p-4 sm:p-5">
                <form
                  method="get"
                  action="/leads/pipeline"
                  className="grid gap-4 md:grid-cols-[1.4fr_1fr_1fr_auto] md:items-end"
                >
                  <div>
                    <label htmlFor="pipeline-q" className={labelClass}>
                      Search saved leads
                    </label>
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink/35"
                        aria-hidden="true"
                      />
                      <input
                        id="pipeline-q"
                        name="q"
                        type="search"
                        defaultValue={q}
                        className={`${inputClass} pl-8`}
                        placeholder="Company name, number, SIC, lender…"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="pipeline-line" className={labelClass}>
                      Finance line
                    </label>
                    <select
                      id="pipeline-line"
                      name="financeLine"
                      defaultValue={
                        FINANCE_LINES.includes(financeLineParam as FinanceLine)
                          ? financeLineParam
                          : ""
                      }
                      className={selectClass}
                    >
                      <option value="">All finance lines</option>
                      {FINANCE_LINES.map((line) => (
                        <option key={line} value={line}>
                          {FINANCE_LINE_LABELS[line]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pipeline-priority" className={labelClass}>
                      Priority
                    </label>
                    <select
                      id="pipeline-priority"
                      name="priority"
                      defaultValue={
                        PRIORITIES.includes(priorityParam as LeadPriority)
                          ? priorityParam
                          : ""
                      }
                      className={selectClass}
                    >
                      <option value="">All priorities</option>
                      <option value="hot">Hot</option>
                      <option value="warm">Warm</option>
                      <option value="cold">Nurture</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <SubmitButton pendingText="Filtering…" variant="secondary">
                      Apply
                    </SubmitButton>
                    {hasFilters ? (
                      <Link
                        href="/leads/pipeline"
                        className={buttonClassName({ variant: "ghost" })}
                      >
                        Clear
                      </Link>
                    ) : null}
                  </div>
                </form>
              </Panel>

              <Suspense key={filterKey} fallback={<PipelineBoardSkeleton />}>
                <PipelineBoardSection
                  q={q}
                  financeLineParam={financeLineParam}
                  priorityParam={priorityParam}
                />
              </Suspense>
            </>
          );
        })}
      </Suspense>
    </div>
  );
}
