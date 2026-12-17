import Link from "next/link";
import { Radar, Search, Workflow } from "lucide-react";
import { requireLeadUser } from "@/lib/leads/auth";
import { getLeads } from "@/lib/leads/store";
import type { FinanceLine, LeadPriority } from "@/lib/leads/types";
import { buttonClassName } from "@/components/leads/button-styles";
import { PipelineBoard } from "@/components/leads/pipeline-board";
import { EmptyState, Panel, Pill, Skeleton } from "@/components/leads/ui";

const FINANCE_LINES: FinanceLine[] = [
  "commercial-mortgages",
  "bridging-loans",
  "development-finance",
  "foreign-national-buy-to-let-mortgages",
];

const PRIORITIES: LeadPriority[] = ["hot", "warm", "cold"];

export async function PipelineBoardSection({
  q,
  financeLineParam,
  priorityParam,
}: {
  q: string;
  financeLineParam: string;
  priorityParam: string;
}) {
  await requireLeadUser();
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
    <div className="space-y-5">
      {allLeads.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 border border-line bg-white px-4 py-3 sm:px-5">
          <Pill tone="neutral">
            Showing {filtered.length} of {allLeads.length} saved lead
            {allLeads.length === 1 ? "" : "s"}
          </Pill>
          <Pill tone="info">{openCount} open</Pill>
          <Pill tone={hotCount > 0 ? "danger" : "neutral"}>{hotCount} hot</Pill>
          <Pill tone={suppressedCount > 0 ? "warning" : "neutral"}>
            {suppressedCount} suppressed
          </Pill>
          {hasFilters ? <Pill tone="positive">Filtered view</Pill> : null}
          <span className="text-[11px] text-ink/45">
            Suppressed leads stay visible here for audit but are excluded from
            CSV exports and must not be contacted.
          </span>
        </div>
      ) : null}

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

export function PipelineBoardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 border border-line bg-white px-4 py-3 sm:px-5">
        <Skeleton className="h-5 w-40 rounded-full" />
        <Skeleton className="h-5 w-16 rounded-full" />
        <Skeleton className="h-5 w-16 rounded-full" />
        <Skeleton className="h-5 w-24 rounded-full" />
      </div>
      <div className="grid gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, col) => (
          <div
            key={col}
            className="border border-line bg-[#FAFBF9] p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-5 w-8 rounded-full" />
            </div>
            {Array.from({ length: 3 }).map((__, card) => (
              <div
                key={card}
                className="border border-line bg-white p-3.5 space-y-2.5"
              >
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PipelineFilterFallback() {
  return (
    <div className="space-y-5">
      <Panel bodyClassName="p-4 sm:p-5">
        <div className="grid gap-4 md:grid-cols-[1.4fr_1fr_1fr_auto]">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-9 w-24 self-end" />
        </div>
      </Panel>
      <PipelineBoardSkeleton />
    </div>
  );
}
