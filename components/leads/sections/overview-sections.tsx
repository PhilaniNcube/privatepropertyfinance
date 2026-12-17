import Link from "next/link";
import {
  ArrowRight,
  Clock3,
  Flame,
  Radar,
  RefreshCw,
  ShieldOff,
  Workflow,
} from "lucide-react";
import { requireLeadUser } from "@/lib/leads/auth";
import {
  daysBetweenIso,
  FINANCE_LINE_LABELS,
  formatDateUk,
  formatRelativeAge,
  todayIso,
} from "@/lib/leads/format";
import { getLeads } from "@/lib/leads/store";
import type { FinanceLine, SavedLead } from "@/lib/leads/types";
import { buttonClassName } from "@/components/leads/button-styles";
import {
  EmptyState,
  Panel,
  Pill,
  PriorityBadge,
  ScoreRing,
  Skeleton,
  StatCard,
  StatusBadge,
} from "@/components/leads/ui";

function isOpenLead(lead: SavedLead): boolean {
  return !["won", "lost", "suppressed"].includes(lead.status);
}

export async function OverviewStatsSection() {
  await requireLeadUser();
  const leads = await getLeads();
  const today = todayIso();

  const openLeads = leads.filter(isOpenLead);
  const hotLeads = openLeads.filter((lead) => lead.priority === "hot");
  const suppressedLeads = leads.filter((lead) => lead.status === "suppressed");
  const exitDue = openLeads.filter((lead) => {
    if (!lead.chargeMaturityDate) return false;
    const days = daysBetweenIso(today, lead.chargeMaturityDate);
    return days >= -14 && days <= 180;
  });

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Saved leads"
        value={leads.length}
        detail={`${openLeads.length} open in pipeline`}
        icon={<Workflow className="h-4 w-4" aria-hidden="true" />}
      />
      <StatCard
        label="Hot leads"
        value={hotLeads.length}
        detail="Score 75+ and still open"
        tone={hotLeads.length > 0 ? "hot" : "default"}
        icon={<Flame className="h-4 w-4" aria-hidden="true" />}
      />
      <StatCard
        label="Exit windows"
        value={exitDue.length}
        detail="Estimated short-term maturities within 6 months"
        tone={exitDue.length > 0 ? "warning" : "default"}
        icon={<Clock3 className="h-4 w-4" aria-hidden="true" />}
      />
      <StatCard
        label="Suppressed"
        value={suppressedLeads.length}
        detail="Opt-outs excluded from export and outreach"
        tone={suppressedLeads.length > 0 ? "hot" : "default"}
        icon={<ShieldOff className="h-4 w-4" aria-hidden="true" />}
      />
    </div>
  );
}

export function OverviewStatsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <div
          key={index}
          className="border border-line border-t-2 border-t-line bg-white p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-4 w-4" />
          </div>
          <Skeleton className="mt-3 h-8 w-14" />
          <Skeleton className="mt-2.5 h-3 w-40" />
        </div>
      ))}
    </div>
  );
}

export async function OverviewPlaybookBadge({
  financeLine,
}: {
  financeLine: FinanceLine;
}) {
  await requireLeadUser();
  const leads = await getLeads();
  const count = leads.filter(
    (lead) => isOpenLead(lead) && lead.financeLine === financeLine,
  ).length;

  return (
    <Pill tone={count > 0 ? "positive" : "neutral"}>{count} in pipeline</Pill>
  );
}

export function OverviewPlaybookBadgeSkeleton() {
  return <Skeleton className="h-5 w-24 rounded-full" />;
}

export async function OverviewPriorityAndExitsSection() {
  await requireLeadUser();
  const leads = await getLeads();
  const today = todayIso();

  const openLeads = leads.filter(isOpenLead);
  const priorityLeads = [...openLeads]
    .sort((left, right) => right.score - left.score)
    .slice(0, 5);

  const exitDue = openLeads
    .filter((lead) => {
      if (!lead.chargeMaturityDate) return false;
      const days = daysBetweenIso(today, lead.chargeMaturityDate);
      return days >= -14 && days <= 180;
    })
    .sort((left, right) =>
      (left.chargeMaturityDate ?? "").localeCompare(right.chargeMaturityDate ?? ""),
    )
    .slice(0, 6);

  return (
    <div className="grid gap-5 xl:grid-cols-[1.25fr_0.95fr]">
      <Panel
        eyebrow="Pipeline warm list"
        title="Priority leads"
        action={
          <Link
            href="/leads/pipeline"
            className={buttonClassName({ variant: "ghost", size: "sm" })}
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
        bodyClassName="p-0"
      >
        {priorityLeads.length ? (
          <ul className="divide-y divide-line">
            {priorityLeads.map((lead) => (
              <li key={lead.id}>
                <Link
                  href={`/leads/pipeline/${lead.id}`}
                  className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-[#FAFBF9] sm:px-5"
                >
                  <ScoreRing
                    score={lead.score}
                    priority={lead.priority}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-ppf-green">
                        {lead.companyName}
                      </p>
                      <PriorityBadge priority={lead.priority} />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink/50">
                      <span>{FINANCE_LINE_LABELS[lead.financeLine]}</span>
                      <span aria-hidden="true">·</span>
                      <span>No. {lead.companyNumber}</span>
                      {lead.incorporatedAt ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeAge(lead.incorporatedAt)}</span>
                        </>
                      ) : null}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {lead.signals.slice(0, 2).map((signal) => (
                        <Pill key={signal.key} tone="neutral">
                          {signal.label}
                        </Pill>
                      ))}
                    </div>
                  </div>
                  <StatusBadge status={lead.status} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="p-5">
            <EmptyState
              icon={<Radar className="h-7 w-7" aria-hidden="true" />}
              title="No saved leads yet"
              description="Run a playbook or build a custom search, then save qualified companies into the pipeline."
              action={
                <Link href="/leads/discover" className={buttonClassName()}>
                  Run first discovery
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              }
            />
          </div>
        )}
      </Panel>

      <Panel
        eyebrow="Bridging & refinance"
        title="Charge exit watchlist"
        action={
          <Link
            href="/leads/discover?playbook=bridging-refinance"
            className={buttonClassName({ variant: "ghost", size: "sm" })}
          >
            Find charges
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
        bodyClassName="p-0"
      >
        {exitDue.length ? (
          <ul className="divide-y divide-line">
            {exitDue.map((lead) => {
              const days = lead.chargeMaturityDate
                ? daysBetweenIso(today, lead.chargeMaturityDate)
                : 0;
              const windowOpen = lead.exitWindowDate
                ? today >= lead.exitWindowDate
                : false;
              return (
                <li key={lead.id}>
                  <Link
                    href={`/leads/pipeline/${lead.id}`}
                    className="block px-4 py-3.5 transition-colors hover:bg-[#FAFBF9] sm:px-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ppf-green">
                          {lead.companyName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink/50">
                          {lead.exitLenderName ?? "Watchlist lender"} · No.{" "}
                          {lead.companyNumber}
                        </p>
                      </div>
                      <Pill tone={windowOpen ? "warning" : "info"}>
                        {days < 0
                          ? `${Math.abs(days)}d past est. maturity`
                          : `${days}d to maturity`}
                      </Pill>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink/55">
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3 w-3" aria-hidden="true" />
                        Est. maturity {formatDateUk(lead.chargeMaturityDate)}
                      </span>
                      <span>
                        {windowOpen
                          ? "Exit window open now"
                          : `Window opens ${formatDateUk(lead.exitWindowDate)}`}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="p-5">
            <EmptyState
              icon={<RefreshCw className="h-7 w-7" aria-hidden="true" />}
              title="No upcoming charge maturities"
              description="Run the Bridging & Refinance playbook and save watchlist-lender matches. Estimated maturity uses your term settings."
            />
          </div>
        )}
      </Panel>
    </div>
  );
}

export function OverviewPriorityAndExitsSkeleton() {
  return (
    <div className="grid gap-5 xl:grid-cols-[1.25fr_0.95fr]">
      <Panel eyebrow="Pipeline warm list" title="Priority leads" bodyClassName="p-0">
        <ul className="divide-y divide-line">
          {Array.from({ length: 3 }).map((_, index) => (
            <li key={index} className="flex items-center gap-4 px-4 py-3.5 sm:px-5">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-64" />
                <div className="flex gap-1.5">
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="h-5 w-28 rounded-full" />
                </div>
              </div>
              <Skeleton className="h-5 w-20 rounded-full" />
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        eyebrow="Bridging & refinance"
        title="Charge exit watchlist"
        bodyClassName="p-0"
      >
        <ul className="divide-y divide-line">
          {Array.from({ length: 3 }).map((_, index) => (
            <li key={index} className="space-y-2 px-4 py-3.5 sm:px-5">
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </div>
              <Skeleton className="h-3 w-52" />
              <Skeleton className="h-3 w-60" />
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
