import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CircleAlert,
  Clock3,
  FileText,
  Globe2,
  History,
  Landmark,
  Repeat2,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import { requireLeadUser } from "@/lib/leads/auth";
import {
  accountsCategoryLabel,
  companyTypeLabel,
  daysBetweenIso,
  formatDateUk,
  formatDateTimeUk,
  formatRelativeAge,
  monthsBetweenIso,
  PRIORITY_LABELS,
  STATUS_LABELS,
  todayIso,
} from "@/lib/leads/format";
import { sicLabel } from "@/lib/leads/playbooks";
import { getLeadById } from "@/lib/leads/store";
import type { LeadStatus } from "@/lib/leads/types";
import {
  restoreSuppressedLeadAction,
  updateLeadStatusAction,
} from "@/app/(dashboard)/leads/actions";
import { CopyButton } from "@/components/leads/copy-button";
import { SubmitButton } from "@/components/leads/submit-button";
import { buttonClassName } from "@/components/leads/button-styles";
import { NoteForm } from "@/components/leads/note-form";
import {
  FinanceLineBadge,
  Panel,
  Pill,
  PriorityBadge,
  ScoreRing,
  SourceBadge,
  StatusBadge,
  selectClass,
} from "@/components/leads/ui";
import { cn } from "@/lib/utils";

type Params = Promise<{ id: string }>;

const STATUS_ORDER: LeadStatus[] = [
  "new",
  "reviewing",
  "contacted",
  "qualified",
  "won",
  "lost",
  "suppressed",
];

const signalToneClass = {
  positive: "bg-[#12B76A]",
  info: "bg-ppf-mid",
  warning: "bg-[#F79009]",
  neutral: "bg-ink/30",
} as const;

export const metadata: Metadata = {
  title: "Lead details",
};

export default async function LeadDetailPage({ params }: { params: Params }) {
  const user = await requireLeadUser();
  const { id } = await params;
  const numericId = Number(id);
  if (!Number.isFinite(numericId) || numericId <= 0) notFound();

  const lead = await getLeadById(numericId);
  if (!lead) notFound();

  const today = todayIso();
  const activeOfficers = lead.officers.filter((officer) => officer.active);
  const charges = [...lead.charges].sort((left, right) => {
    if (left.isActive !== right.isActive) return left.isActive ? -1 : 1;
    return (right.createdOn ?? "").localeCompare(left.createdOn ?? "");
  });
  const daysToMaturity = lead.chargeMaturityDate
    ? daysBetweenIso(today, lead.chargeMaturityDate)
    : null;
  const playbookName =
    lead.sourceQuery && typeof lead.sourceQuery.playbookName === "string"
      ? lead.sourceQuery.playbookName
      : null;
  const activities = [...lead.activities].reverse();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/leads/pipeline"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ppf-mid hover:text-ppf-green"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to pipeline
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {lead.outreachBrief ? (
            <CopyButton
              text={lead.outreachBrief}
              label="Copy outreach brief"
              variant="secondary"
            />
          ) : null}
          {lead.source === "companies-house" ? (
            <a
              href={`https://find-and-update.company-information.service.gov.uk/company/${encodeURIComponent(lead.companyNumber)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClassName({ variant: "ghost" })}
            >
              Companies House
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ppf-mid">
              Lead #{lead.id} · No. {lead.companyNumber}
            </p>
            <SourceBadge source={lead.source} />
          </div>
          <h1 className="mt-1.5 font-serif text-[clamp(1.85rem,3.2vw,2.6rem)] leading-[1.05] tracking-[-0.02em] text-ppf-green">
            {lead.companyName}
          </h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <FinanceLineBadge financeLine={lead.financeLine} />
            <StatusBadge status={lead.status} />
            <PriorityBadge priority={lead.priority} />
            {lead.nonUkResidency ? (
              <Pill tone="positive">
                <Globe2 className="h-3 w-3" aria-hidden="true" />
                Overseas decision maker
              </Pill>
            ) : null}
            {lead.serialDeveloper ? (
              <Pill tone="positive">
                <Repeat2 className="h-3 w-3" aria-hidden="true" />
                Serial developer / operator
              </Pill>
            ) : null}
            {playbookName ? <Pill tone="neutral">{playbookName}</Pill> : null}
          </div>
        </div>
        <div className="flex items-center gap-3 border border-line bg-white px-4 py-3">
          <ScoreRing score={lead.score} priority={lead.priority} size="lg" />
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
              Lead score
            </p>
            <p className="mt-0.5 font-serif text-xl text-ppf-green">
              {PRIORITY_LABELS[lead.priority]}
            </p>
            <p className="text-[11px] text-ink/50">out of 100</p>
          </div>
        </div>
      </div>

      {lead.status === "suppressed" ? (
        <div className="flex flex-wrap items-start justify-between gap-3 border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3.5 text-[#B42318] sm:px-5">
          <div className="flex max-w-3xl items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold">Suppressed — do not contact</p>
              <p className="mt-1 text-xs leading-relaxed text-[#B42318]/80">
                This company or its decision makers have opted out (or an admin
                has suppressed the record). It is excluded from CSV exports and
                should not be included in outreach. Only an administrator can
                restore it after reviewing the opt-out.
              </p>
            </div>
          </div>
          {user.role === "admin" ? (
            <form action={restoreSuppressedLeadAction.bind(null, lead.id)}>
              <SubmitButton
                variant="danger"
                pendingText="Restoring…"
                title="Admin only: move the suppressed lead back to New"
              >
                Restore to New
              </SubmitButton>
            </form>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-5">
          <Panel
            eyebrow="Explainable scoring"
            title={`Why this lead scored ${lead.score}`}
            action={<StatusBadge status={lead.status} />}
          >
            {lead.scoreBreakdown.length ? (
              <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
                {lead.scoreBreakdown.map((item) => (
                  <div key={item.key}>
                    <div className="flex items-start justify-between gap-4">
                      <p className="text-[13px] font-semibold leading-snug text-ppf-green">
                        {item.label}
                      </p>
                      <p
                        className={cn(
                          "shrink-0 text-[13px] font-semibold tabular-nums",
                          item.points > 0
                            ? "text-[#067647]"
                            : item.points < 0
                              ? "text-[#B42318]"
                              : "text-ink/50",
                        )}
                      >
                        {item.points > 0 ? "+" : ""}
                        {item.points}
                      </p>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden bg-[#EEF2EF]">
                      <div
                        className={cn(
                          "h-full rounded-r-full",
                          item.points > 0
                            ? "bg-ppf-mid"
                            : item.points < 0
                              ? "bg-[#D92D20]"
                              : "bg-ink/20",
                        )}
                        style={{
                          width: `${Math.min(100, (Math.abs(item.points) / 25) * 100)}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink/60">
                      {item.reason}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink/55">
                No score components were stored for this lead. Re-run discovery
                to refresh the breakdown.
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-[11px] text-ink/50">
              <span>Score capped 0–100.</span>
              <span aria-hidden="true">·</span>
              <span>Hot 75+ · Warm 50–74 · Nurture under 50</span>
              <span aria-hidden="true">·</span>
              <span>Watchlist and term assumptions live in Settings.</span>
            </div>
          </Panel>

          <Panel eyebrow="Signals" title="What triggered this lead">
            {lead.signals.length ? (
              <ul className="grid gap-3 sm:grid-cols-2">
                {lead.signals.map((signal) => (
                  <li
                    key={signal.key}
                    className="border border-line bg-[#FAFBF9] px-3.5 py-3"
                  >
                    <div className="flex items-start gap-2">
                      <span
                        className={cn(
                          "mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full",
                          signalToneClass[signal.tone],
                        )}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-[13px] font-semibold leading-snug text-ppf-green">
                          {signal.label}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-ink/60">
                          {signal.detail}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink/55">
                No specific signals were stored. Qualify manually using the
                officer and charge data below.
              </p>
            )}
          </Panel>

          <Panel
            eyebrow="Officers & PSCs"
            title="Decision makers"
            action={<Pill tone="neutral">{activeOfficers.length} active officer{activeOfficers.length === 1 ? "" : "s"}</Pill>}
          >
            {lead.officers.length || lead.pscs.length ? (
              <div className="space-y-4">
                {lead.officers.length ? (
                  <div>
                    <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-ppf-mid">
                      <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                      Officers
                    </h3>
                    <ul className="divide-y divide-line border border-line">
                      {lead.officers.map((officer, index) => (
                        <li
                          key={`${officer.name}-${index}`}
                          className="flex flex-wrap items-start justify-between gap-3 px-3.5 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-ppf-green">
                                {officer.name}
                              </p>
                              {!officer.active ? (
                                <Pill tone="neutral">Resigned</Pill>
                              ) : null}
                              {officer.isNonUk ? (
                                <Pill tone="positive">Non-UK</Pill>
                              ) : null}
                            </div>
                            <p className="mt-0.5 text-[11px] capitalize text-ink/50">
                              {officer.role.replace(/-/g, " ")}
                              {officer.occupation ? ` · ${officer.occupation}` : ""}
                              {officer.appointedOn
                                ? ` · appointed ${formatDateUk(officer.appointedOn)}`
                                : ""}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {officer.countryOfResidence || officer.nationality ? (
                              <Pill
                                tone={
                                  officer.countryOfResidence
                                    ? officer.isNonUk
                                      ? "positive"
                                      : "neutral"
                                    : "neutral"
                                }
                              >
                                {officer.countryOfResidence || officer.nationality}
                              </Pill>
                            ) : null}
                            {officer.nationality &&
                            officer.countryOfResidence &&
                            officer.nationality !== officer.countryOfResidence ? (
                              <Pill tone="neutral">{officer.nationality}</Pill>
                            ) : null}
                            {officer.appointmentCount != null ? (
                              <Pill
                                tone={
                                  officer.appointmentCount >= 3
                                    ? "positive"
                                    : "neutral"
                                }
                              >
                                {officer.appointmentCount} appointment
                                {officer.appointmentCount === 1 ? "" : "s"}
                              </Pill>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {lead.pscs.length ? (
                  <div>
                    <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-ppf-mid">
                      <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Persons with significant control
                    </h3>
                    <ul className="divide-y divide-line border border-line">
                      {lead.pscs.map((psc, index) => (
                        <li
                          key={`${psc.name}-${index}`}
                          className="flex flex-wrap items-start justify-between gap-3 px-3.5 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-ppf-green">
                                {psc.name}
                              </p>
                              {psc.isNonUk ? (
                                <Pill tone="positive">Non-UK</Pill>
                              ) : null}
                              {psc.ceasedOn ? (
                                <Pill tone="neutral">Ceased</Pill>
                              ) : null}
                            </div>
                            <p className="mt-0.5 text-[11px] text-ink/50">
                              {psc.kind?.replace(/-/g, " ") ?? "PSC"}
                              {psc.naturesOfControl?.length
                                ? ` · ${psc.naturesOfControl
                                    .map((nature) => nature.replace(/-/g, " "))
                                    .join(", ")}`
                                : ""}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {psc.countryOfResidence || psc.nationality ? (
                              <Pill tone={psc.isNonUk ? "positive" : "neutral"}>
                                {psc.countryOfResidence || psc.nationality}
                              </Pill>
                            ) : null}
                            {psc.notifiedOn ? (
                              <Pill tone="neutral">
                                Notified {formatDateUk(psc.notifiedOn)}
                              </Pill>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-ink/55">
                No officer or PSC records were stored with this lead.
              </p>
            )}
          </Panel>

          <Panel
            eyebrow="Charges"
            title="Charges & exit timing"
            action={
              lead.chargeMaturityDate ? (
                <Pill tone={daysToMaturity != null && daysToMaturity <= 120 ? "warning" : "info"}>
                  <Clock3 className="h-3 w-3" aria-hidden="true" />
                  Est. maturity {formatDateUk(lead.chargeMaturityDate)}
                </Pill>
              ) : undefined
            }
          >
            {charges.length ? (
              <div className="space-y-3">
                {lead.exitLenderName || lead.exitWindowDate ? (
                  <div className="border-l-2 border-[#F79009] bg-[#FFFAEB] px-3.5 py-3 text-[12px] leading-relaxed text-[#93370D]">
                    <p className="font-semibold">
                      {lead.exitLenderName
                        ? `Watchlist lender: ${lead.exitLenderName}`
                        : "Short-term charge tracked"}
                    </p>
                    <p className="mt-0.5">
                      {lead.exitWindowDate
                        ? `Exit follow-up window opens ${formatDateUk(lead.exitWindowDate)}`
                        : "Exit window not calculated"}
                      {lead.chargeMaturityDate
                        ? ` · estimated maturity ${formatDateUk(lead.chargeMaturityDate)}`
                        : ""}
                      {daysToMaturity != null
                        ? daysToMaturity < 0
                          ? ` (${Math.abs(daysToMaturity)} days past estimate)`
                          : ` (${daysToMaturity} days remaining)`
                        : ""}
                    </p>
                  </div>
                ) : null}
                <ul className="space-y-3">
                  {charges.map((charge, index) => {
                    const age =
                      charge.createdOn != null
                        ? monthsBetweenIso(charge.createdOn, today)
                        : null;
                    return (
                      <li
                        key={charge.id ?? `${charge.chargeCode}-${index}`}
                        className="border border-line px-3.5 py-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="flex items-center gap-1.5 text-sm font-semibold text-ppf-green">
                              <Landmark className="h-3.5 w-3.5 shrink-0 text-ppf-mid" aria-hidden="true" />
                              {charge.personsEntitled.join(", ") || "Lender not listed"}
                            </p>
                            <p className="mt-1 text-[11px] text-ink/55">
                              Charge {charge.chargeCode ?? "—"}
                              {charge.classification ? ` · ${charge.classification}` : ""}
                              {charge.createdOn
                                ? ` · created ${formatDateUk(charge.createdOn)}`
                                : ""}
                              {age != null ? ` (${age} months old)` : ""}
                              {charge.amountSecured ? ` · ${charge.amountSecured}` : ""}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <Pill tone={charge.isActive ? "warning" : "neutral"}>
                              {charge.status}
                            </Pill>
                            {charge.isWatchlistMatch ? (
                              <Pill tone="positive">
                                Watchlist: {charge.lenderMatch}
                              </Pill>
                            ) : null}
                          </div>
                        </div>
                        {charge.createdOn ? (
                          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2 text-[11px] text-ink/55">
                            <span>
                              Est. maturity{" "}
                              {formatDateUk(charge.estimatedMaturityDate)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Exit window opens{" "}
                              {formatDateUk(charge.exitWindowDate)}
                            </span>
                            {charge.isInExitWindow ? (
                              <Pill tone="warning">Window open now</Pill>
                            ) : charge.isExitWindowUpcoming ? (
                              <Pill tone="info">Approaching</Pill>
                            ) : null}
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-ink/55">
                No charges on record. If this is a bridging lead, re-run
                discovery later or verify the company on Companies House.
              </p>
            )}
          </Panel>

          <Panel eyebrow="Audit trail" title="Notes & activity">
            <NoteForm leadId={lead.id} />
            <div className="mt-5 border-t border-line pt-4">
              <h3 className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-ppf-mid">
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                Timeline
              </h3>
              {activities.length ? (
                <ol className="space-y-3">
                  {activities.map((activity) => (
                    <li key={activity.id} className="flex gap-3">
                      <span
                        className={cn(
                          "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                          activity.type === "note"
                            ? "bg-ppf-mid"
                            : activity.type === "status"
                              ? "bg-[#F79009]"
                              : "bg-[#12B76A]",
                        )}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1 border-b border-line pb-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Pill tone="neutral">
                            {activity.type === "note"
                              ? "Note"
                              : activity.type === "status"
                                ? "Stage change"
                                : "Saved"}
                          </Pill>
                          <p className="text-[11px] text-ink/45">
                            {formatDateTimeUk(activity.at)}
                            {activity.by ? ` · ${activity.by}` : ""}
                          </p>
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-ink/75">
                          {activity.text}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-xs text-ink/50">No activity recorded yet.</p>
              )}
            </div>
          </Panel>
        </div>

        <aside className="space-y-5">
          <Panel eyebrow="Workflow" title="Pipeline stage">
            {lead.status === "suppressed" ? (
              <div className="space-y-3">
                <p className="text-sm leading-relaxed text-ink/65">
                  This lead is suppressed. Contact is blocked and it is excluded
                  from CSV exports.
                </p>
                {user.role === "admin" ? (
                  <form action={restoreSuppressedLeadAction.bind(null, lead.id)}>
                    <SubmitButton variant="danger" pendingText="Restoring…">
                      Restore to New (admin)
                    </SubmitButton>
                  </form>
                ) : (
                  <p className="text-[11px] text-ink/50">
                    Ask an administrator if the opt-out needs reviewing.
                  </p>
                )}
              </div>
            ) : (
              <form
                action={updateLeadStatusAction.bind(null, lead.id)}
                className="space-y-3"
              >
                <div>
                  <label
                    htmlFor="lead-status"
                    className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55"
                  >
                    Move to stage
                  </label>
                  <select
                    id="lead-status"
                    name="status"
                    defaultValue={lead.status}
                    className={selectClass}
                  >
                    {STATUS_ORDER.map((status) => (
                      <option key={status} value={status}>
                        {status === "suppressed"
                          ? "Suppressed (do not contact)"
                          : STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-[11px] leading-relaxed text-ink/50">
                  Marking as Contacted records the last contacted date.
                  Suppressed removes the lead from exports and flags
                  do-not-contact.
                </p>
                <SubmitButton pendingText="Updating stage…" className="w-full">
                  Update stage
                </SubmitButton>
              </form>
            )}
            {lead.lastContactedAt ? (
              <p className="mt-3 border-t border-line pt-3 text-[11px] text-ink/50">
                Last marked contacted{" "}
                {formatDateTimeUk(lead.lastContactedAt)}
              </p>
            ) : null}
          </Panel>

          <Panel eyebrow="Company profile" title="Register facts">
            <dl className="space-y-3 text-[12.5px]">
              <div className="flex items-start gap-2">
                <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ppf-mid" aria-hidden="true" />
                <div>
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.13em] text-ink/45">
                    Company type
                  </dt>
                  <dd className="mt-0.5 text-ink/75">
                    {companyTypeLabel(lead.companyType)}
                    {lead.companyStatus ? ` · ${lead.companyStatus}` : ""}
                  </dd>
                </div>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.13em] text-ink/45">
                  Incorporated
                </dt>
                <dd className="mt-0.5 text-ink/75">
                  {lead.incorporatedAt
                    ? `${formatDateUk(lead.incorporatedAt)} · ${formatRelativeAge(lead.incorporatedAt)}`
                    : "Not recorded"}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.13em] text-ink/45">
                  Registered office
                </dt>
                <dd className="mt-0.5 leading-relaxed text-ink/75">
                  {lead.registeredOffice || "Not recorded"}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.13em] text-ink/45">
                  Accounts
                </dt>
                <dd className="mt-0.5 text-ink/75">
                  {accountsCategoryLabel(lead.accountsCategory)}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.13em] text-ink/45">
                  SIC codes
                </dt>
                <dd className="mt-1">
                  {lead.sicCodes.length ? (
                    <ul className="space-y-1 text-ink/75">
                      {lead.sicCodes.map((code) => (
                        <li key={code}>
                          <span className="font-semibold text-ppf-green">
                            {code}
                          </span>{" "}
                          — {sicLabel(code)}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-ink/50">None recorded</span>
                  )}
                </dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
              <SourceBadge source={lead.source} />
              <Pill tone="neutral">
                Updated {formatDateTimeUk(lead.updatedAt)}
              </Pill>
            </div>
          </Panel>

          {lead.outreachBrief ? (
            <Panel eyebrow="Outreach" title="Brief">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-ppf-green">
                  <span className="inline-flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-ppf-mid" aria-hidden="true" />
                    View plain-text brief
                  </span>
                  <span className="text-[11px] font-normal text-ink/45 group-open:hidden">
                    Show
                  </span>
                  <span className="hidden text-[11px] font-normal text-ink/45 group-open:inline">
                    Hide
                  </span>
                </summary>
                <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap border border-line bg-[#FAFBF9] p-3 font-sans text-[11.5px] leading-relaxed text-ink/70">
                  {lead.outreachBrief}
                </pre>
              </details>
              <div className="mt-3">
                <CopyButton
                  text={lead.outreachBrief}
                  label="Copy brief"
                  variant="secondary"
                  className="w-full"
                />
              </div>
            </Panel>
          ) : null}

          <Panel eyebrow="Compliance" title="Data use reminder">
            <ul className="space-y-2.5 text-[11.5px] leading-relaxed text-ink/60">
              <li className="flex gap-2">
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ppf-mid" aria-hidden="true" />
                Companies House provides public company and officer data only —
                never personal email addresses, phone numbers or websites.
              </li>
              <li className="flex gap-2">
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ppf-mid" aria-hidden="true" />
                B2B outreach needs a documented lawful basis (usually
                legitimate interests), a privacy notice and a clear opt-out.
              </li>
              <li className="flex gap-2">
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ppf-mid" aria-hidden="true" />
                Move opted-out contacts to Suppressed immediately. Suppressed
                leads are excluded from CSV exports and flagged do-not-contact.
              </li>
            </ul>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
