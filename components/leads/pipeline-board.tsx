import Link from "next/link";
import { ArrowUpRight, Clock3, Globe2, Repeat2 } from "lucide-react";
import { FINANCE_LINE_LABELS, formatDateUk, formatRelativeAge } from "@/lib/leads/format";
import type { LeadStatus, SavedLead } from "@/lib/leads/types";
import { Pill, PriorityBadge, ScoreRing, StatusBadge } from "./ui";

const BOARD_COLUMNS: Array<{
  status: LeadStatus;
  label: string;
  hint: string;
  accent: string;
}> = [
  {
    status: "new",
    label: "New",
    hint: "Freshly saved, not yet reviewed",
    accent: "border-t-[#F79009]",
  },
  {
    status: "reviewing",
    label: "Reviewing",
    hint: "Checking the signal and decision makers",
    accent: "border-t-ppf-mid",
  },
  {
    status: "contacted",
    label: "Contacted",
    hint: "First outreach made",
    accent: "border-t-[#2E90FA]",
  },
  {
    status: "qualified",
    label: "Qualified",
    hint: "Fit confirmed — move to proposal",
    accent: "border-t-[#12B76A]",
  },
  {
    status: "won",
    label: "Won",
    hint: "Converted to a live facility / client",
    accent: "border-t-ppf-green",
  },
];

function LeadCard({ lead }: { lead: SavedLead }) {
  return (
    <Link
      href={`/leads/pipeline/${lead.id}`}
      className="group block border border-line bg-white p-3 transition-all hover:border-ppf-mid/50 hover:shadow-[0_2px_10px_rgba(0,36,32,0.06)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.11em] text-ink/45">
            {FINANCE_LINE_LABELS[lead.financeLine]}
          </p>
          <h3 className="mt-1 font-serif text-[17px] leading-snug text-ppf-green group-hover:text-ppf-mid">
            {lead.companyName}
          </h3>
          <p className="mt-1 text-[11px] text-ink/45">No. {lead.companyNumber}</p>
        </div>
        <ScoreRing score={lead.score} priority={lead.priority} size="sm" />
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <PriorityBadge priority={lead.priority} />
        {lead.source === "demo" ? <Pill tone="warning">Demo</Pill> : null}
        {lead.nonUkResidency ? (
          <Pill tone="positive">
            <Globe2 className="h-3 w-3" aria-hidden="true" />
            Overseas
          </Pill>
        ) : null}
        {lead.serialDeveloper ? (
          <Pill tone="positive">
            <Repeat2 className="h-3 w-3" aria-hidden="true" />
            Serial
          </Pill>
        ) : null}
      </div>

      {lead.chargeMaturityDate ? (
        <p className="mt-2.5 flex items-center gap-1.5 text-[11px] font-medium text-[#B54708]">
          <Clock3 className="h-3 w-3 shrink-0" aria-hidden="true" />
          {lead.exitLenderName ? `${lead.exitLenderName} · ` : ""}
          est. maturity {formatDateUk(lead.chargeMaturityDate)}
        </p>
      ) : null}

      <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[11px] text-ink/50">
        <span>
          {lead.incorporatedAt ? formatRelativeAge(lead.incorporatedAt) : "Age unknown"}
        </span>
        <span className="inline-flex items-center gap-1 font-semibold text-ppf-mid">
          Open lead
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}

export function PipelineBoard({ leads }: { leads: SavedLead[] }) {
  const activeLeads = leads.filter((lead) => lead.status !== "suppressed" && lead.status !== "lost");
  const closedLeads = leads.filter(
    (lead) => lead.status === "suppressed" || lead.status === "lost",
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
        {BOARD_COLUMNS.map((column) => {
          const columnLeads = activeLeads
            .filter((lead) => lead.status === column.status)
            .sort((left, right) => right.score - left.score);
          return (
            <section
              key={column.status}
              className={`flex min-h-[220px] flex-col border border-t-2 border-line bg-[#FAFBF9] p-3 ${column.accent}`}
            >
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-serif text-base text-ppf-green">
                    {column.label}
                  </h2>
                  <p className="mt-0.5 text-[11px] leading-snug text-ink/50">
                    {column.hint}
                  </p>
                </div>
                <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-1.5 text-xs font-semibold tabular-nums text-ppf-green ring-1 ring-line">
                  {columnLeads.length}
                </span>
              </div>
              <div className="space-y-2.5">
                {columnLeads.length ? (
                  columnLeads.map((lead) => <LeadCard key={lead.id} lead={lead} />)
                ) : (
                  <div className="border border-dashed border-line px-3 py-6 text-center text-[11px] leading-relaxed text-ink/40">
                    No leads at this stage yet.
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {closedLeads.length ? (
        <section className="border border-line bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
            <div>
              <h2 className="font-serif text-lg text-ppf-green">
                Closed &amp; suppressed
              </h2>
              <p className="text-xs text-ink/50">
                Lost opportunities and opt-outs. Suppressed records are excluded
                from CSV exports and must not be contacted.
              </p>
            </div>
            <Pill tone="neutral">{closedLeads.length} records</Pill>
          </div>
          <div className="divide-y divide-line">
            {closedLeads.map((lead) => (
              <Link
                key={lead.id}
                href={`/leads/pipeline/${lead.id}`}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#FAFBF9] sm:px-5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ppf-green">
                    {lead.companyName}
                  </p>
                  <p className="text-[11px] text-ink/50">
                    {FINANCE_LINE_LABELS[lead.financeLine]} · No.{" "}
                    {lead.companyNumber}
                    {lead.chargeMaturityDate
                      ? ` · est. maturity ${formatDateUk(lead.chargeMaturityDate)}`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={lead.status} />
                  <ScoreRing score={lead.score} priority={lead.priority} size="sm" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
