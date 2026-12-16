import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  CalendarClock,
  Check,
  CircleAlert,
  Landmark,
  UserRound,
} from "lucide-react";
import { saveCandidateAction } from "@/app/(dashboard)/leads/actions";
import {
  accountsCategoryLabel,
  companyTypeLabel,
  formatDateUk,
  formatRelativeAge,
  monthsBetweenIso,
  todayIso,
} from "@/lib/leads/format";
import { sicLabel } from "@/lib/leads/playbooks";
import type { LeadCandidate, LeadSignal } from "@/lib/leads/types";
import { CopyButton } from "./copy-button";
import { SubmitButton } from "./submit-button";
import { buttonClassName } from "./button-styles";
import { FinanceLineBadge, Pill, ScoreRing } from "./ui";
import { cn } from "@/lib/utils";

const signalToneClass: Record<LeadSignal["tone"], string> = {
  positive: "bg-[#12B76A]",
  info: "bg-ppf-mid",
  warning: "bg-[#F79009]",
  neutral: "bg-ink/30",
};

function companyHouseUrl(companyNumber: string): string {
  return `https://find-and-update.company-information.service.gov.uk/company/${encodeURIComponent(companyNumber)}`;
}

export function LeadDiscoveryCard({
  candidate,
  savedLeadId,
}: {
  candidate: LeadCandidate;
  savedLeadId?: number | null;
}) {
  const today = todayIso();
  const activeOfficers = candidate.officers.filter((officer) => officer.active);
  const charges = [...candidate.charges].sort((left, right) => {
    if (left.isActive !== right.isActive) return left.isActive ? -1 : 1;
    return (right.createdOn ?? "").localeCompare(left.createdOn ?? "");
  });

  return (
    <article className="overflow-hidden border border-line bg-white">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-[22px] leading-tight text-ppf-green">
              {candidate.companyName}
            </h2>
            {candidate.isDemo ? (
              <Pill tone="warning">Demo sample</Pill>
            ) : (
              <Pill tone="positive">Companies House</Pill>
            )}
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium uppercase tracking-[0.11em] text-ink/50">
            <span>No. {candidate.companyNumber}</span>
            <span aria-hidden="true">·</span>
            <span>{companyTypeLabel(candidate.companyType)}</span>
            <span aria-hidden="true">·</span>
            <span>{candidate.companyStatus ?? "unknown status"}</span>
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <FinanceLineBadge financeLine={candidate.financeLine} />
            {candidate.incorporatedAt ? (
              <Pill tone="neutral">
                <CalendarClock className="h-3 w-3" aria-hidden="true" />
                {formatRelativeAge(candidate.incorporatedAt)} ·{" "}
                {formatDateUk(candidate.incorporatedAt)}
              </Pill>
            ) : null}
            {candidate.accountsCategory ? (
              <Pill tone="neutral">
                {accountsCategoryLabel(candidate.accountsCategory)}
              </Pill>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
              Priority
            </p>
            <p className="mt-0.5 text-sm font-semibold text-ppf-green">
              {candidate.priority === "hot"
                ? "Hot lead"
                : candidate.priority === "warm"
                  ? "Warm lead"
                  : "Nurture"}
            </p>
          </div>
          <ScoreRing score={candidate.score} priority={candidate.priority} size="lg" />
        </div>
      </div>

      <div className="grid lg:grid-cols-[1.18fr_0.92fr]">
        <div className="space-y-5 border-b border-line px-5 py-5 sm:px-6 lg:border-b-0 lg:border-r">
          <section>
            <h3 className="mb-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ppf-mid">
              Lead signals
            </h3>
            {candidate.signals.length ? (
              <ul className="space-y-2">
                {candidate.signals.slice(0, 5).map((signal) => (
                  <li key={signal.key} className="flex gap-2.5">
                    <span
                      className={cn(
                        "mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full",
                        signalToneClass[signal.tone],
                      )}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold leading-snug text-ppf-green">
                        {signal.label}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-ink/60">
                        {signal.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-ink/55">
                No standout signals found — qualify manually before outreach.
              </p>
            )}
            {candidate.signals.length > 5 ? (
              <p className="mt-2 text-[11px] text-ink/45">
                +{candidate.signals.length - 5} more signal
                {candidate.signals.length - 5 === 1 ? "" : "s"} in the saved outreach
                brief.
              </p>
            ) : null}
          </section>

          <section>
            <h3 className="mb-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ppf-mid">
              Score breakdown
            </h3>
            <div className="space-y-2.5">
              {candidate.breakdown.map((item) => (
                <div key={item.key}>
                  <div className="flex items-start justify-between gap-4">
                    <p className="text-[13px] font-medium leading-snug text-ink/85">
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
                  <div className="mt-1 h-1.5 overflow-hidden bg-[#EEF2EF]">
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
                  <p className="mt-1 text-[11px] leading-relaxed text-ink/55">
                    {item.reason}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <div>
              <h3 className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ppf-mid">
                Registered office
              </h3>
              <p className="flex items-start gap-2 text-xs leading-relaxed text-ink/70">
                <Building2
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ppf-mid"
                  aria-hidden="true"
                />
                {candidate.registeredOffice || "Address not returned"}
              </p>
            </div>
            <div>
              <h3 className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ppf-mid">
                SIC codes
              </h3>
              {candidate.sicCodes.length ? (
                <ul className="space-y-1 text-xs leading-relaxed text-ink/70">
                  {candidate.sicCodes.map((code) => (
                    <li key={code}>
                      <span className="font-semibold text-ppf-green">{code}</span>{" "}
                      — {sicLabel(code)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-ink/50">No SIC codes on record</p>
              )}
            </div>
          </section>
        </div>

        <div className="space-y-5 bg-[#FAFBFA] px-5 py-5 sm:px-6">
          <section>
            <h3 className="mb-2.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ppf-mid">
              <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
              Decision makers
            </h3>
            {activeOfficers.length || candidate.pscs.length ? (
              <div className="space-y-2.5">
                {activeOfficers.slice(0, 3).map((officer, index) => (
                  <div
                    key={`${officer.name}-${index}`}
                    className="border border-line bg-white px-3 py-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-ppf-green">
                          {officer.name}
                        </p>
                        <p className="mt-0.5 text-[11px] capitalize text-ink/50">
                          {officer.role.replace(/-/g, " ")}
                          {officer.occupation ? ` · ${officer.occupation}` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {officer.isNonUk ? (
                          <Pill tone="positive">
                            {officer.countryOfResidence || officer.nationality || "Non-UK"}
                          </Pill>
                        ) : officer.countryOfResidence || officer.nationality ? (
                          <Pill tone="neutral">
                            {officer.countryOfResidence || officer.nationality}
                          </Pill>
                        ) : null}
                        {officer.appointmentCount != null ? (
                          <Pill
                            tone={
                              officer.appointmentCount >= 3 ? "positive" : "neutral"
                            }
                          >
                            {officer.appointmentCount} appt
                            {officer.appointmentCount === 1 ? "" : "s"}
                          </Pill>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))}
                {candidate.pscs
                  .filter((psc) => !psc.ceasedOn)
                  .slice(0, 2)
                  .map((psc) => (
                    <div
                      key={psc.name}
                      className="flex flex-wrap items-center justify-between gap-2 border border-dashed border-line px-3 py-2"
                    >
                      <p className="text-[11px] text-ink/65">
                        <span className="font-semibold text-ppf-green">PSC:</span>{" "}
                        {psc.name}
                        {psc.naturesOfControl?.length
                          ? ` · ${psc.naturesOfControl[0].replace(/-/g, " ")}`
                          : ""}
                      </p>
                      {psc.countryOfResidence || psc.nationality ? (
                        <Pill tone={psc.isNonUk ? "positive" : "neutral"}>
                          {psc.countryOfResidence || psc.nationality}
                        </Pill>
                      ) : null}
                    </div>
                  ))}
              </div>
            ) : (
              <p className="text-xs text-ink/55">
                No officers or PSCs returned by the API.
              </p>
            )}
          </section>

          <section>
            <h3 className="mb-2.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ppf-mid">
              <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
              Charges &amp; exit timing
            </h3>
            {charges.length ? (
              <div className="space-y-2">
                {charges.slice(0, 3).map((charge, index) => {
                  const age =
                    charge.createdOn != null
                      ? monthsBetweenIso(charge.createdOn, today)
                      : null;
                  return (
                    <div
                      key={charge.id ?? `${charge.chargeCode}-${index}`}
                      className="border border-line bg-white px-3 py-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-xs font-semibold leading-snug text-ppf-green">
                          {charge.personsEntitled.join(", ") || "Lender not listed"}
                        </p>
                        <Pill tone={charge.isActive ? "warning" : "neutral"}>
                          {charge.status}
                        </Pill>
                      </div>
                      <p className="mt-1 text-[11px] text-ink/55">
                        {charge.createdOn
                          ? `Created ${formatDateUk(charge.createdOn)}${age != null ? ` · ${age} month${age === 1 ? "" : "s"} old` : ""}`
                          : "Creation date not returned"}
                        {charge.amountSecured ? ` · ${charge.amountSecured}` : ""}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {charge.isWatchlistMatch ? (
                          <Pill tone="positive">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            Watchlist: {charge.lenderMatch}
                          </Pill>
                        ) : null}
                        {charge.isInExitWindow ? (
                          <Pill tone="warning">
                            Exit window open · est. maturity{" "}
                            {formatDateUk(charge.estimatedMaturityDate)}
                          </Pill>
                        ) : charge.isExitWindowUpcoming ? (
                          <Pill tone="info">
                            Window opens {formatDateUk(charge.exitWindowDate)}
                          </Pill>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-ink/55">
                No charges on record at Companies House.
              </p>
            )}
          </section>

          {candidate.sharedOfficeCount > 1 ? (
            <div className="flex gap-2 border border-[#FEDF89] bg-[#FFFAEB] px-3 py-2.5 text-[11px] leading-relaxed text-[#93370D]">
              <CircleAlert
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <p>
                Shared registered office with{" "}
                {candidate.sharedOfficeCount - 1} other result
                {candidate.sharedOfficeCount - 1 === 1 ? "" : "s"}. Deduplicate
                formation-agent addresses before treating them as separate
                borrowers.
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-[#F7F8F5] px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          {savedLeadId ? (
            <Link
              href={`/leads/pipeline/${savedLeadId}`}
              className={buttonClassName({ variant: "secondary" })}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Saved — open lead
            </Link>
          ) : (
            <form action={saveCandidateAction.bind(null, candidate)}>
              <SubmitButton pendingText="Saving…">
                Save to pipeline
              </SubmitButton>
            </form>
          )}
          <CopyButton text={candidate.outreachBrief} />
          {!candidate.isDemo ? (
            <a
              href={companyHouseUrl(candidate.companyNumber)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClassName({ variant: "ghost" })}
            >
              Companies House
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </div>
        <p className="text-[11px] text-ink/45">
          {candidate.isDemo
            ? "Illustrative sample — not a live Companies House record"
            : `Live filing data · qualified ${formatDateUk(today)}`}
        </p>
      </div>
    </article>
  );
}
