import type { Metadata } from "next";
import Link from "next/link";
import { Download, Radar, Search, Workflow } from "lucide-react";
import { requireLeadUser } from "@/lib/leads/auth";
import { FINANCE_LINE_LABELS } from "@/lib/leads/format";
import { getLeads } from "@/lib/leads/store";
import type { FinanceLine, LeadPriority } from "@/lib/leads/types";
import { buttonClassName } from "@/components/leads/button-styles";
import { PipelineBoard } from "@/components/leads/pipeline-board";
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

export default async function PipelinePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireLeadUser();
  const params = await searchParams;
  const q = first(params.q).trim();
  const financeLineParam = first(params.financeLine);
  const priorityParam = first(params.priority);

  const allLeads = await getLeads();
  const filtered = allLeads.filter((lead) => {
    if (
      financeLineParam &&
      FINANCE_LINES.includes(financeLineParam as FinanceLine) &&
      lead.financeLine !== financeLineParam
    ) {
      return false;
    }
    if (
      priorityParam &&
      PRIORITIES.includes(priorityParam as LeadPriority) &&
      lead.priority !== priorityParam
    ) {
      return false;
    }
    if (q) {
      const haystack = [
        lead.companyName,
        lead.companyNumber,
        lead.registeredOffice ?? "",
        lead.exitLenderName ?? "",
        ...lead.sicCodes,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  const openCount = allLeads.filter(
    (lead) => !["won", "lost", "suppressed"].includes(lead.status),
  ).length;
  const hotCount = allLeads.filter(
    (lead) =>
      lead.priority === "hot" &&
      !["won", "lost", "suppressed"].includes(lead.status),
  ).length;
  const suppressedCount = allLeads.filter(
    (lead) => lead.status === "suppressed",
  ).length;

  const hasFilters = Boolean(q || financeLineParam || priorityParam);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Saved pipeline"
        title="Work the leads worth calling."
        description={
          allLeads.length
            ? `${openCount} open lead${openCount === 1 ? "" : "s"} · ${hotCount} hot · ${suppressedCount} suppressed. Move stages, add notes, copy outreach briefs and keep the audit trail in one place.`
            : "Save qualified companies from Discover and move them through the pipeline from first review to live facility."
        }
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
        {allLeads.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <Pill tone="neutral">
              Showing {filtered.length} of {allLeads.length} saved lead
              {allLeads.length === 1 ? "" : "s"}
            </Pill>
            {hasFilters ? <Pill tone="info">Filtered view</Pill> : null}
            <span className="text-[11px] text-ink/45">
              Suppressed leads stay visible here for audit but are excluded
              from CSV exports and must not be contacted.
            </span>
          </div>
        ) : null}
      </Panel>

      {allLeads.length === 0 ? (
        <Panel eyebrow="Pipeline" title="Your lead queue is empty">
          <EmptyState
            icon={<Workflow className="h-7 w-7" aria-hidden="true" />}
            title="Save your first qualified company"
            description="Open Discover, run one of the four playbooks or build a custom SIC search, then hit “Save to pipeline” on a company that fits your ticket size."
            action={
              <Link href="/leads/discover" className={buttonClassName()}>
                <Radar className="h-3.5 w-3.5" aria-hidden="true" />
                Run discovery
              </Link>
            }
          />
        </Panel>
      ) : filtered.length === 0 ? (
        <Panel eyebrow="Filtered view" title="No leads match those filters">
          <EmptyState
            icon={<Search className="h-7 w-7" aria-hidden="true" />}
            title="Try a broader search"
            description="Clear the search text or switch finance line and priority back to all."
            action={
              <Link
                href="/leads/pipeline"
                className={buttonClassName({ variant: "secondary" })}
              >
                Clear filters
              </Link>
            }
          />
        </Panel>
      ) : (
        <PipelineBoard leads={filtered} />
      )}
    </div>
  );
}
