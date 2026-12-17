"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Building2,
  Check,
  ChevronRight,
  CircleAlert,
  Globe2,
  Info,
  Landmark,
  Loader2,
  Radar,
  RefreshCw,
  UserRound,
} from "lucide-react";
import {
  companyTypeLabel,
  findMatchingOfficerForPsc,
  formatDateUk,
  formatMonthYear,
  formatNatureOfControl,
  formatPscKind,
  monthsBetweenIso,
  todayIso,
} from "@/lib/leads/format";
import type {
  ChargeSummary,
  CompanyChargesLookupResponse,
  DecisionMakerConnectedCompany,
  DecisionMakerPortfolioResponse,
  DecisionMakerPortfolioSummary,
  DirectoryPersonCompanyMatch,
  OfficerSummary,
  PscSummary,
} from "@/lib/leads/types";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { buttonClassName } from "./button-styles";
import { Pill } from "./ui";
import { cn } from "@/lib/utils";

export type SelectedDecisionMaker = {
  officerId?: string;
  name: string;
  subtitle?: string;
  sourceKind: "officer" | "psc";
};

type FilterMode = "all" | "with-charges" | "active";

// Module-level cache so reopening the same decision maker across cards on the page is instant.
const portfolioCache = new Map<string, DecisionMakerPortfolioResponse>();

function buildCacheKey(params: {
  officerId?: string;
  name: string;
  companyNumber?: string;
  isDemo: boolean;
}): string {
  if (params.officerId) {
    return `officer:${params.officerId}:demo=${params.isDemo ? "1" : "0"}`;
  }
  return `name:${params.name.trim().toLowerCase()}::${(params.companyNumber ?? "").trim().toUpperCase()}::demo=${params.isDemo ? "1" : "0"}`;
}

function companiesHouseCompanyUrl(companyNumber: string): string {
  return `https://find-and-update.company-information.service.gov.uk/company/${encodeURIComponent(companyNumber)}`;
}

function companiesHouseChargesUrl(companyNumber: string): string {
  return `${companiesHouseCompanyUrl(companyNumber)}/charges`;
}

function hasExplicitMonetaryValue(amountSecured: string): boolean {
  return /(?:£|gbp|usd|eur|\$|€)\s*\d|\d[\d,.]*\s*(?:gbp|pounds|million|m\b|k\b)/i.test(
    amountSecured,
  );
}

function recalculateSummary(
  totalAppointments: number,
  companies: DecisionMakerConnectedCompany[],
): DecisionMakerPortfolioSummary {
  let activeCompaniesCount = 0;
  let checkedCompaniesCount = 0;
  let uncheckedCompaniesCount = 0;
  let companiesWithOutstandingCharges = 0;
  let totalOutstandingCharges = 0;
  let totalSatisfiedCharges = 0;
  let watchlistMatchesCount = 0;

  for (const company of companies) {
    const isCompanyActive =
      !company.companyStatus || company.companyStatus.toLowerCase() === "active";
    if (isCompanyActive) activeCompaniesCount += 1;

    if (company.chargesStatus === "loaded") {
      checkedCompaniesCount += 1;
      if (company.outstandingChargesCount > 0) {
        companiesWithOutstandingCharges += 1;
      }
      totalOutstandingCharges += company.outstandingChargesCount;
      totalSatisfiedCharges += company.satisfiedChargesCount;
      watchlistMatchesCount += company.watchlistMatchCount;
    } else if (company.chargesStatus === "not_checked") {
      uncheckedCompaniesCount += 1;
    }
  }

  return {
    totalAppointments,
    totalConnectedCompanies: companies.length,
    activeCompaniesCount,
    checkedCompaniesCount,
    uncheckedCompaniesCount,
    companiesWithOutstandingCharges,
    totalOutstandingCharges,
    totalSatisfiedCharges,
    watchlistMatchesCount,
  };
}

function ChargeDetailRow({
  charge,
  today,
}: {
  charge: ChargeSummary;
  today: string;
}) {
  const age =
    charge.createdOn != null ? monthsBetweenIso(charge.createdOn, today) : null;
  const amountText = charge.amountSecured?.trim() || null;
  const explicitValue = amountText ? hasExplicitMonetaryValue(amountText) : false;

  return (
    <div className="border border-line bg-[#FAFBF9] px-3 py-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-xs font-semibold leading-snug text-ppf-green">
          {charge.personsEntitled.join(", ") || "Lender not listed"}
        </p>
        <div className="flex flex-wrap items-center gap-1">
          <Pill tone={charge.isActive ? "warning" : "neutral"}>
            {charge.status}
          </Pill>
          {charge.isWatchlistMatch ? (
            <Pill tone="positive">
              <Check className="h-3 w-3" aria-hidden="true" />
              Watchlist: {charge.lenderMatch}
            </Pill>
          ) : null}
        </div>
      </div>

      <div className="mt-2 border-l-2 border-ppf-mid/40 bg-white px-2.5 py-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/50">
            Value / Amount secured
          </span>
          {amountText ? (
            <Pill tone={explicitValue ? "positive" : "info"}>
              {explicitValue ? "Amount stated" : "Register wording"}
            </Pill>
          ) : null}
        </div>
        {amountText ? (
          <p className="mt-1 text-xs font-medium leading-relaxed text-ppf-green">
            {amountText}
          </p>
        ) : (
          <p className="mt-1 text-[11px] italic text-ink/50">
            Loan value not disclosed on Companies House register
          </p>
        )}
      </div>

      {(charge.particularsFlags && charge.particularsFlags.length > 0) ||
      charge.particularsDescription ? (
        <div className="mt-2 space-y-1.5">
          {charge.particularsFlags && charge.particularsFlags.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {charge.particularsFlags.map((flag) => (
                <Pill key={flag} tone="neutral" className="text-[10px]">
                  {flag}
                </Pill>
              ))}
            </div>
          ) : null}
          {charge.particularsDescription ? (
            <p className="text-[11px] leading-relaxed text-ink/65">
              <span className="font-semibold text-ink/75">Particulars: </span>
              {charge.particularsDescription}
            </p>
          ) : null}
        </div>
      ) : null}

      <p className="mt-2 text-[11px] text-ink/55">
        {charge.chargeCode ? `Charge ${charge.chargeCode} · ` : ""}
        {charge.createdOn
          ? `Created ${formatDateUk(charge.createdOn)}${age != null ? ` (${age} mo${age === 1 ? "" : "s"} old)` : ""}`
          : "Creation date not returned"}
        {charge.resolvedOn ? ` · Satisfied ${formatDateUk(charge.resolvedOn)}` : ""}
      </p>

      {charge.isInExitWindow || charge.isExitWindowUpcoming ? (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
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
      ) : null}
    </div>
  );
}

export function DecisionMakerPortfolioSheet({
  open,
  onOpenChange,
  selected,
  onSelectPerson,
  companyNumber,
  companyName,
  matchedCompanies,
  isDemo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selected: SelectedDecisionMaker | null;
  onSelectPerson?: (person: SelectedDecisionMaker) => void;
  companyNumber?: string;
  companyName?: string;
  matchedCompanies?: DirectoryPersonCompanyMatch[];
  isDemo: boolean;
}) {
  const [ambiguousOverride, setAmbiguousOverride] = useState<{
    forSelected: SelectedDecisionMaker | null;
    person: SelectedDecisionMaker;
  } | null>(null);
  const internalSelected =
    ambiguousOverride && ambiguousOverride.forSelected === selected
      ? ambiguousOverride.person
      : selected;

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<DecisionMakerPortfolioResponse | null>(null);
  const [filterState, setFilterState] = useState<{
    cacheKey: string | null;
    mode: FilterMode;
  }>({ cacheKey: null, mode: "all" });
  const [checkingCompanies, setCheckingCompanies] = useState<
    Record<string, boolean>
  >({});
  const [activeCacheKey, setActiveCacheKey] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const today = todayIso();

  const currentCacheKey = internalSelected
    ? buildCacheKey({
        officerId: internalSelected.officerId,
        name: internalSelected.name,
        companyNumber,
        isDemo,
      })
    : null;
  const filterMode: FilterMode =
    filterState.cacheKey === currentCacheKey ? filterState.mode : "all";

  function setFilterMode(mode: FilterMode) {
    setFilterState({ cacheKey: currentCacheKey, mode });
  }

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const loadPortfolio = useCallback(
    async (
      person: SelectedDecisionMaker,
      options: { bypassCache?: boolean } = {},
    ) => {
      const cacheKey = buildCacheKey({
        officerId: person.officerId,
        name: person.name,
        companyNumber,
        isDemo,
      });
      setActiveCacheKey(cacheKey);

      if (!options.bypassCache && portfolioCache.has(cacheKey)) {
        setData(portfolioCache.get(cacheKey)!);
        setLoading(false);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setData(null);

      try {
        const search = new URLSearchParams();
        if (person.officerId) {
          search.set("officerId", person.officerId);
        } else {
          search.set("name", person.name);
        }
        if (companyNumber) {
          search.set("companyNumber", companyNumber);
        }
        if (isDemo) {
          search.set("demo", "true");
        }

        const response = await fetch(
          `/leads/decision-maker?${search.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          },
        );
        const payload = (await response.json()) as DecisionMakerPortfolioResponse;
        if (controller.signal.aborted) return;

        if (payload.ok) {
          portfolioCache.set(cacheKey, payload);
        }
        setData(payload);
      } catch (error) {
        if (controller.signal.aborted) return;
        setData({
          ok: false,
          error:
            error instanceof Error && error.message
              ? error.message
              : "Could not query Companies House for this decision maker.",
        });
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [companyNumber, isDemo],
  );

  useEffect(() => {
    if (!open || !internalSelected) return;
    const timer = setTimeout(() => {
      void loadPortfolio(internalSelected);
    }, 0);
    return () => clearTimeout(timer);
  }, [open, internalSelected, loadPortfolio]);

  function selectAmbiguousCandidate(candidate: {
    officerId: string;
    name: string;
  }) {
    const person: SelectedDecisionMaker = {
      officerId: candidate.officerId,
      name: candidate.name,
      subtitle: internalSelected?.subtitle,
      sourceKind: internalSelected?.sourceKind ?? "psc",
    };
    setAmbiguousOverride({ forSelected: selected, person });
    onSelectPerson?.(person);
  }

  async function handleCheckCompanyCharges(targetCompanyNumber: string) {
    setCheckingCompanies((prev) => ({ ...prev, [targetCompanyNumber]: true }));
    try {
      const search = new URLSearchParams({
        companyNumber: targetCompanyNumber,
      });
      if (isDemo) search.set("demo", "true");

      const response = await fetch(
        `/leads/company-charges?${search.toString()}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        },
      );
      const payload = (await response.json()) as CompanyChargesLookupResponse;

      setData((prev) => {
        if (!prev || !prev.ok) return prev;
        const nextCompanies = prev.companies.map((company) => {
          if (company.companyNumber !== targetCompanyNumber) return company;
          if (!payload.ok) {
            return {
              ...company,
              chargesStatus: "error" as const,
              chargesError: payload.error,
            };
          }
          return {
            ...company,
            chargesStatus: "loaded" as const,
            chargesError: null,
            totalChargesCount: payload.totalChargesCount,
            outstandingChargesCount: payload.outstandingChargesCount,
            satisfiedChargesCount: payload.satisfiedChargesCount,
            watchlistMatchCount: payload.watchlistMatchCount,
            charges: payload.charges,
          };
        });

        const nextState: DecisionMakerPortfolioResponse = {
          ...prev,
          companies: nextCompanies,
          summary: recalculateSummary(prev.summary.totalAppointments, nextCompanies),
          requestsUsed: payload.ok
            ? prev.requestsUsed + payload.requestsUsed
            : prev.requestsUsed,
          rateLimit: payload.ok ? payload.rateLimit : prev.rateLimit,
        };
        if (activeCacheKey) {
          portfolioCache.set(activeCacheKey, nextState);
        }
        return nextState;
      });
    } catch {
      setData((prev) => {
        if (!prev || !prev.ok) return prev;
        return {
          ...prev,
          companies: prev.companies.map((company) =>
            company.companyNumber === targetCompanyNumber
              ? {
                  ...company,
                  chargesStatus: "error",
                  chargesError: "Network error while checking charges.",
                }
              : company,
          ),
        };
      });
    } finally {
      setCheckingCompanies((prev) => ({ ...prev, [targetCompanyNumber]: false }));
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      abortRef.current?.abort();
    }
    onOpenChange(nextOpen);
  }

  const filteredCompanies = useMemo(() => {
    if (!data || !data.ok) return [];
    return data.companies.filter((company) => {
      if (filterMode === "with-charges") {
        return company.outstandingChargesCount > 0;
      }
      if (filterMode === "active") {
        return (
          !company.companyStatus ||
          company.companyStatus.toLowerCase() === "active"
        );
      }
      return true;
    });
  }, [data, filterMode]);

  const dobLabel =
    data && data.ok ? formatMonthYear(data.person.dateOfBirth) : null;

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="right"
        className="flex h-full w-full flex-col gap-0 overflow-hidden bg-[#F7F8F5] p-0 sm:max-w-2xl"
      >
        <SheetHeader className="flex-none border-b border-line bg-white px-5 py-4 pr-12 text-left sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ppf-mid">
                Decision maker portfolio
              </span>
              {data && data.ok ? (
                <Pill tone={data.mode === "live" ? "positive" : "warning"}>
                  {data.mode === "live" ? "Live API" : "Demo data"}
                </Pill>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {data && data.ok && data.person.appointmentsUrl ? (
                <a
                  href={data.person.appointmentsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClassName({ variant: "ghost", size: "sm" })}
                >
                  Companies House
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              ) : null}
              {internalSelected ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    loadPortfolio(internalSelected, { bypassCache: true })
                  }
                  className={buttonClassName({
                    variant: "secondary",
                    size: "sm",
                  })}
                >
                  <RefreshCw
                    className={cn("h-3 w-3", loading && "animate-spin")}
                    aria-hidden="true"
                  />
                  Refresh
                </button>
              ) : null}
            </div>
          </div>
          <SheetTitle className="mt-1 font-serif text-xl leading-tight text-ppf-green">
            {data && data.ok
              ? data.person.name
              : internalSelected?.name || "Decision maker"}
          </SheetTitle>
          <SheetDescription className="text-xs text-ink/60">
            {internalSelected?.subtitle ? (
              <span className="capitalize">{internalSelected.subtitle}</span>
            ) : null}
            {dobLabel ? (
              <span>
                {internalSelected?.subtitle ? " · " : ""}Born {dobLabel}
              </span>
            ) : null}
            {companyName || companyNumber ? (
              <span>
                {internalSelected?.subtitle || dobLabel ? " · " : ""}From{" "}
                {companyName || "Company"}
                {companyNumber ? ` (${companyNumber})` : ""}
              </span>
            ) : !internalSelected?.subtitle && !dobLabel ? (
              <span>Companies House appointments &amp; registered charges</span>
            ) : null}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          {loading ? (
            <div className="space-y-3" aria-busy="true">
              <div className="flex items-center gap-2 border border-line bg-white px-4 py-3 text-xs font-medium text-ppf-green">
                <Loader2
                  className="h-4 w-4 animate-spin text-ppf-mid"
                  aria-hidden="true"
                />
                Querying Companies House appointments and company charges…
              </div>
              <div className="grid grid-cols-3 gap-3">
                {[1, 2, 3].map((slot) => (
                  <div
                    key={slot}
                    className="h-20 animate-pulse border border-line bg-white/80"
                  />
                ))}
              </div>
              {[1, 2, 3].map((slot) => (
                <div
                  key={slot}
                  className="h-32 animate-pulse border border-line bg-white/80"
                />
              ))}
            </div>
          ) : data && !data.ok ? (
            <div className="border border-[#FECDCA] bg-[#FEF3F2] px-4 py-4 text-[#B42318]">
              <div className="flex items-start gap-2.5">
                <CircleAlert
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    Companies House lookup failed
                  </p>
                  <p className="mt-1 text-xs leading-relaxed">{data.error}</p>
                  {internalSelected ? (
                    <button
                      type="button"
                      onClick={() =>
                        loadPortfolio(internalSelected, { bypassCache: true })
                      }
                      className={buttonClassName({
                        variant: "danger",
                        size: "sm",
                        className: "mt-3",
                      })}
                    >
                      Try again
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : data && data.ok && data.resolution === "not_found" ? (
            <div className="space-y-4">
              <div className="border border-line bg-white px-5 py-6 text-center">
                <UserRound
                  className="mx-auto h-7 w-7 text-ppf-mid"
                  aria-hidden="true"
                />
                <h3 className="mt-3 font-serif text-lg text-ppf-green">
                  No officer appointment record found
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink/60">
                  {data.notice ||
                    "Companies House only provides cross-company appointment links for company officers (directors/secretaries). Shareholder-only PSCs do not have an officer appointments endpoint."}
                </p>
              </div>

              {matchedCompanies && matchedCompanies.length > 0 ? (
                <div className="space-y-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ppf-mid">
                    Matched company records ({matchedCompanies.length})
                  </p>
                  {matchedCompanies.map((company) => (
                    <article
                      key={company.companyNumber}
                      className="border border-line bg-white px-4 py-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h4 className="font-serif text-[17px] leading-snug text-ppf-green">
                              {company.companyName}
                            </h4>
                            {company.companyStatus ? (
                              <Pill
                                tone={
                                  company.companyStatus.toLowerCase() ===
                                  "active"
                                    ? "positive"
                                    : "neutral"
                                }
                              >
                                {company.companyStatus}
                              </Pill>
                            ) : null}
                          </div>
                          <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.1em] text-ink/50">
                            No. {company.companyNumber}
                            {company.companyType
                              ? ` · ${companyTypeLabel(company.companyType)}`
                              : ""}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {company.isPsc ? (
                              <Pill tone="info">
                                {formatPscKind(company.pscKind)}
                              </Pill>
                            ) : null}
                            {company.roles.map((role) => (
                              <Pill key={role} tone="neutral" className="capitalize">
                                {role.replace(/-/g, " ")}
                              </Pill>
                            ))}
                            {company.naturesOfControl.map((nature) => (
                              <Pill key={nature} tone="neutral">
                                {formatNatureOfControl(nature)}
                              </Pill>
                            ))}
                          </div>
                          {company.notifiedOn ? (
                            <p className="mt-1.5 text-[11px] text-ink/55">
                              Notified {formatDateUk(company.notifiedOn)}
                              {company.ceasedOn
                                ? ` · Ceased ${formatDateUk(company.ceasedOn)}`
                                : ""}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          <Link
                            href={`/leads/discover?playbook=custom&query=${encodeURIComponent(company.companyNumber)}`}
                            className={buttonClassName({
                              variant: "secondary",
                              size: "sm",
                            })}
                          >
                            <Radar className="h-3 w-3" aria-hidden="true" />
                            Qualify
                          </Link>
                          {data.mode === "live" ? (
                            <a
                              href={companiesHouseCompanyUrl(
                                company.companyNumber,
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={buttonClassName({
                                variant: "ghost",
                                size: "sm",
                              })}
                            >
                              Company
                              <ArrowUpRight
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                            </a>
                          ) : null}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : null}
            </div>
          ) : data && data.ok && data.resolution === "ambiguous" ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2 border border-[#FEDF89] bg-[#FFFAEB] px-3.5 py-3 text-xs leading-relaxed text-[#93370D]">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>
                  {data.notice ||
                    "Multiple officer profiles matched this name. Choose the matching officer below to inspect their connected companies and charges."}
                </p>
              </div>
              <ul className="space-y-2">
                {(data.candidates ?? []).map((candidate) => {
                  const candidateDob = formatMonthYear(candidate.dateOfBirth);
                  return (
                    <li key={candidate.officerId}>
                      <button
                        type="button"
                        onClick={() => selectAmbiguousCandidate(candidate)}
                        className="flex w-full items-start justify-between gap-3 border border-line bg-white px-4 py-3 text-left transition-colors hover:border-ppf-mid hover:bg-ppf-wash/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ppf-mid/40"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ppf-green">
                            {candidate.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-ink/55">
                            {candidateDob
                              ? `Born ${candidateDob}`
                              : "DOB not listed"}
                            {candidate.addressSnippet
                              ? ` · ${candidate.addressSnippet}`
                              : ""}
                          </p>
                          {candidate.description ? (
                            <p className="mt-1 text-[11px] text-ink/50">
                              {candidate.description}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {candidate.appointmentCount != null ? (
                            <Pill tone="neutral">
                              {candidate.appointmentCount} appt
                              {candidate.appointmentCount === 1 ? "" : "s"}
                            </Pill>
                          ) : null}
                          <ChevronRight
                            className="h-4 w-4 text-ppf-mid"
                            aria-hidden="true"
                          />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : data && data.ok ? (
            <>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="border border-line bg-white px-3.5 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-ink/50">
                    Connected companies
                  </p>
                  <p className="mt-1.5 font-serif text-2xl leading-none text-ppf-green tabular-nums">
                    {data.summary.totalConnectedCompanies}
                  </p>
                  <p className="mt-1.5 text-[11px] text-ink/55">
                    {data.summary.activeCompaniesCount} active ·{" "}
                    {data.summary.totalAppointments} total appt
                    {data.summary.totalAppointments === 1 ? "" : "s"}
                  </p>
                </div>
                <div
                  className={cn(
                    "border px-3.5 py-3",
                    data.summary.companiesWithOutstandingCharges > 0
                      ? "border-[#FEDF89] bg-[#FFFAEB]"
                      : "border-line bg-white",
                  )}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-ink/50">
                    With outstanding loans
                  </p>
                  <p className="mt-1.5 font-serif text-2xl leading-none text-ppf-green tabular-nums">
                    {data.summary.companiesWithOutstandingCharges}
                  </p>
                  <p className="mt-1.5 text-[11px] text-ink/55">
                    out of {data.summary.checkedCompaniesCount} checked
                  </p>
                </div>
                <div className="border border-line bg-white px-3.5 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-ink/50">
                    Outstanding charges
                  </p>
                  <p className="mt-1.5 font-serif text-2xl leading-none text-ppf-green tabular-nums">
                    {data.summary.totalOutstandingCharges}
                  </p>
                  <p className="mt-1.5 text-[11px] text-ink/55">
                    {data.summary.watchlistMatchesCount} watchlist ·{" "}
                    {data.summary.totalSatisfiedCharges} satisfied
                  </p>
                </div>
              </div>

              {data.notice ? (
                <div className="flex items-start gap-2 border border-[#FEDF89] bg-[#FFFAEB] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[#93370D]">
                  <Info
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <p>{data.notice}</p>
                </div>
              ) : null}

              <div className="flex items-start gap-2 border border-[#B9E0D9] bg-[#EDF7F5] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[#005249]">
                <Landmark
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <p>
                  Any loan value or secured amount returned by Companies House (
                  <code className="font-mono text-[10.5px]">secured_details</code>{" "}
                  /{" "}
                  <code className="font-mono text-[10.5px]">amount_secured</code>
                  ) and charge particulars appear below. Post-April 2013 MR01
                  filings often omit monetary values on the public API — use
                  each company&apos;s Charges link to view the registered deed PDF.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      id: "all",
                      label: `All (${data.companies.length})`,
                    },
                    {
                      id: "with-charges",
                      label: `With outstanding charges (${data.summary.companiesWithOutstandingCharges})`,
                    },
                    {
                      id: "active",
                      label: `Active companies (${data.summary.activeCompaniesCount})`,
                    },
                  ] as const
                ).map((tab) => {
                  const active = filterMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilterMode(tab.id)}
                      className={
                        active
                          ? "inline-flex h-7 items-center rounded-[3px] bg-ppf-green px-2.5 text-[11px] font-semibold text-white"
                          : "inline-flex h-7 items-center rounded-[3px] border border-line bg-white px-2.5 text-[11px] font-semibold text-ink/65 transition-colors hover:border-ppf-mid/40 hover:text-ppf-green"
                      }
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {filteredCompanies.length === 0 ? (
                <div className="border border-dashed border-line bg-white px-5 py-8 text-center">
                  <Building2
                    className="mx-auto h-6 w-6 text-ppf-mid"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-sm font-semibold text-ppf-green">
                    No companies match this filter
                  </p>
                  <p className="mt-1 text-xs text-ink/55">
                    Switch back to All to inspect every connected company.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredCompanies.map((company) => {
                    const activeCharges = company.charges.filter(
                      (charge) => charge.isActive,
                    );
                    const satisfiedCharges = company.charges.filter(
                      (charge) => !charge.isActive,
                    );
                    const isCompanyActive =
                      !company.companyStatus ||
                      company.companyStatus.toLowerCase() === "active";
                    const isChecking = Boolean(
                      checkingCompanies[company.companyNumber],
                    );

                    return (
                      <article
                        key={company.companyNumber}
                        className="border border-line bg-white"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h4 className="font-serif text-[17px] leading-snug text-ppf-green">
                                {company.companyName}
                              </h4>
                              {company.isCurrentLeadCompany ? (
                                <Pill tone="brand">Current lead</Pill>
                              ) : null}
                              <Pill tone={isCompanyActive ? "positive" : "neutral"}>
                                {company.companyStatus || "unknown"}
                              </Pill>
                            </div>
                            <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.1em] text-ink/50">
                              No. {company.companyNumber}
                            </p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-ink/65">
                              {company.roles.map((role, idx) => (
                                <span
                                  key={`${role.role}-${role.appointedOn ?? idx}`}
                                  className="inline-flex items-center gap-1 rounded-[2px] bg-[#F4F5F2] px-1.5 py-0.5 capitalize"
                                >
                                  {role.role.replace(/-/g, " ")}
                                  {role.appointedOn
                                    ? ` (${formatDateUk(role.appointedOn)}${role.resignedOn ? ` – ${formatDateUk(role.resignedOn)}` : " – present"})`
                                    : role.resignedOn
                                      ? ` (resigned ${formatDateUk(role.resignedOn)})`
                                      : ""}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                            {company.chargesStatus === "loaded" ? (
                              company.outstandingChargesCount > 0 ? (
                                <Pill tone="warning">
                                  {company.outstandingChargesCount} outstanding
                                </Pill>
                              ) : (
                                <Pill tone="neutral">0 outstanding</Pill>
                              )
                            ) : null}
                            <Link
                              href={`/leads/discover?playbook=custom&query=${encodeURIComponent(company.companyNumber)}`}
                              className={buttonClassName({
                                variant: "secondary",
                                size: "sm",
                              })}
                            >
                              <Radar className="h-3 w-3" aria-hidden="true" />
                              Qualify
                            </Link>
                            {data.mode === "live" ? (
                              <>
                                <a
                                  href={companiesHouseCompanyUrl(
                                    company.companyNumber,
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={buttonClassName({
                                    variant: "ghost",
                                    size: "sm",
                                  })}
                                >
                                  Company
                                  <ArrowUpRight
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                </a>
                                <a
                                  href={companiesHouseChargesUrl(
                                    company.companyNumber,
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={buttonClassName({
                                    variant: "ghost",
                                    size: "sm",
                                  })}
                                >
                                  Charges
                                  <ArrowUpRight
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                </a>
                              </>
                            ) : null}
                          </div>
                        </div>

                        <div className="px-4 py-3">
                          {company.chargesStatus === "not_checked" ? (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs text-ink/60">
                                Charges not auto-checked yet to conserve API
                                budget.
                              </p>
                              <button
                                type="button"
                                disabled={isChecking}
                                onClick={() =>
                                  handleCheckCompanyCharges(
                                    company.companyNumber,
                                  )
                                }
                                className={buttonClassName({
                                  variant: "secondary",
                                  size: "sm",
                                })}
                              >
                                {isChecking ? (
                                  <Loader2
                                    className="h-3 w-3 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Landmark
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                )}
                                {isChecking ? "Checking…" : "Check charges"}
                              </button>
                            </div>
                          ) : company.chargesStatus === "error" ? (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#B42318]">
                              <span>
                                {company.chargesError ||
                                  "Could not load charges."}
                              </span>
                              <button
                                type="button"
                                disabled={isChecking}
                                onClick={() =>
                                  handleCheckCompanyCharges(
                                    company.companyNumber,
                                  )
                                }
                                className={buttonClassName({
                                  variant: "danger",
                                  size: "sm",
                                })}
                              >
                                Retry charges
                              </button>
                            </div>
                          ) : company.charges.length === 0 ? (
                            <p className="text-xs text-ink/55">
                              No charges or loans registered at Companies House.
                            </p>
                          ) : (
                            <div className="space-y-2.5">
                              {activeCharges.length > 0 ? (
                                <div className="space-y-2">
                                  {activeCharges.map((charge, chargeIndex) => (
                                    <ChargeDetailRow
                                      key={
                                        charge.id ??
                                        `${company.companyNumber}-active-${charge.chargeCode ?? chargeIndex}`
                                      }
                                      charge={charge}
                                      today={today}
                                    />
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs text-ink/60">
                                  No outstanding charges — all registered
                                  charges are satisfied.
                                </p>
                              )}

                              {satisfiedCharges.length > 0 ? (
                                <details className="border-t border-line pt-2">
                                  <summary className="cursor-pointer text-[11px] font-semibold text-ppf-mid hover:text-ppf-green">
                                    Show {satisfiedCharges.length} satisfied
                                    charge
                                    {satisfiedCharges.length === 1 ? "" : "s"}
                                  </summary>
                                  <div className="mt-2 space-y-2">
                                    {satisfiedCharges.map(
                                      (charge, chargeIndex) => (
                                        <ChargeDetailRow
                                          key={
                                            charge.id ??
                                            `${company.companyNumber}-sat-${charge.chargeCode ?? chargeIndex}`
                                          }
                                          charge={charge}
                                          today={today}
                                        />
                                      ),
                                    )}
                                  </div>
                                </details>
                              ) : null}
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          ) : null}
        </div>

        <div className="flex flex-none flex-wrap items-center justify-between gap-2 border-t border-line bg-white px-5 py-3 text-[11px] text-ink/55 sm:px-6">
          <span>
            {data && data.ok
              ? `${data.requestsUsed} API call${data.requestsUsed === 1 ? "" : "s"} used for this lookup`
              : "Companies House officer & charge lookup"}
          </span>
          {data && data.ok ? (
            <span>
              {data.rateLimit.remaining} / {data.rateLimit.limit} window budget
              left
            </span>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function DecisionMakersSection({
  companyNumber,
  companyName,
  officers,
  pscs,
  isDemo,
  variant = "card",
}: {
  companyNumber: string;
  companyName: string;
  officers: OfficerSummary[];
  pscs: PscSummary[];
  isDemo: boolean;
  variant?: "card" | "detail";
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<SelectedDecisionMaker | null>(null);

  const activeOfficers = useMemo(
    () => officers.filter((officer) => officer.active),
    [officers],
  );
  const activePscs = useMemo(
    () => pscs.filter((psc) => !psc.ceasedOn),
    [pscs],
  );

  function openOfficer(officer: OfficerSummary) {
    setSelected({
      officerId: officer.id,
      name: officer.name,
      subtitle: `${officer.role.replace(/-/g, " ")}${officer.countryOfResidence || officer.nationality ? ` · ${officer.countryOfResidence || officer.nationality}` : ""}`,
      sourceKind: "officer",
    });
    setOpen(true);
  }

  function openPsc(psc: PscSummary) {
    const matchedOfficer = findMatchingOfficerForPsc(psc.name, officers);
    setSelected({
      officerId: matchedOfficer?.id,
      name: matchedOfficer?.name ?? psc.name,
      subtitle: matchedOfficer
        ? `PSC & ${matchedOfficer.role.replace(/-/g, " ")}`
        : "Person with significant control",
      sourceKind: "psc",
    });
    setOpen(true);
  }

  return (
    <>
      {variant === "card" ? (
        <section>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ppf-mid">
              <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
              Decision makers
            </h3>
            {activeOfficers.length || activePscs.length ? (
              <span className="text-[10.5px] text-ink/50">
                Click a name to check connected companies &amp; charges
              </span>
            ) : null}
          </div>
          {activeOfficers.length || pscs.length ? (
            <div className="space-y-2.5">
              {activeOfficers.slice(0, 3).map((officer, index) => (
                <div
                  key={`${officer.name}-${index}`}
                  className="border border-line bg-white px-3 py-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openOfficer(officer)}
                        title="Inspect connected companies & charges on Companies House"
                        className="group inline-flex max-w-full items-center gap-1 rounded-[2px] text-left text-[13px] font-semibold text-ppf-green underline decoration-ppf-mid/40 decoration-1 underline-offset-2 transition-colors hover:text-ppf-mid hover:decoration-ppf-mid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ppf-mid/40 active:opacity-80"
                      >
                        <span className="truncate">{officer.name}</span>
                        <ChevronRight
                          className="h-3.5 w-3.5 shrink-0 text-ppf-mid/70 transition-transform group-hover:translate-x-0.5 group-hover:text-ppf-mid"
                          aria-hidden="true"
                        />
                      </button>
                      <p className="mt-0.5 text-[11px] capitalize text-ink/50">
                        {officer.role.replace(/-/g, " ")}
                        {officer.occupation ? ` · ${officer.occupation}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {officer.isNonUk ? (
                        <Pill tone="positive">
                          {officer.countryOfResidence ||
                            officer.nationality ||
                            "Non-UK"}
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
              {activePscs.slice(0, 2).map((psc) => (
                <div
                  key={psc.name}
                  className="flex flex-wrap items-center justify-between gap-2 border border-dashed border-line px-3 py-2"
                >
                  <p className="text-[11px] text-ink/65">
                    <span className="font-semibold text-ppf-green">PSC:</span>{" "}
                    <button
                      type="button"
                      onClick={() => openPsc(psc)}
                      title="Inspect connected companies & charges on Companies House"
                      className="inline-flex items-center gap-0.5 rounded-[2px] font-semibold text-ppf-green underline decoration-ppf-mid/40 decoration-1 underline-offset-2 transition-colors hover:text-ppf-mid hover:decoration-ppf-mid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ppf-mid/40 active:opacity-80"
                    >
                      {psc.name}
                      <ChevronRight
                        className="h-3 w-3 shrink-0 text-ppf-mid/70"
                        aria-hidden="true"
                      />
                    </button>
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
      ) : officers.length || pscs.length ? (
        <div className="space-y-4">
          <p className="text-xs text-ink/55">
            Click any officer or PSC name to query Companies House for their
            connected companies and outstanding charges/loans.
          </p>
          {officers.length ? (
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-ppf-mid">
                <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                Officers
              </h3>
              <ul className="divide-y divide-line border border-line">
                {officers.map((officer, index) => (
                  <li
                    key={`${officer.name}-${index}`}
                    className="flex flex-wrap items-start justify-between gap-3 px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openOfficer(officer)}
                          title="Inspect connected companies & charges on Companies House"
                          className="group inline-flex items-center gap-1 rounded-[2px] text-left text-sm font-semibold text-ppf-green underline decoration-ppf-mid/40 decoration-1 underline-offset-2 transition-colors hover:text-ppf-mid hover:decoration-ppf-mid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ppf-mid/40 active:opacity-80"
                        >
                          {officer.name}
                          <ChevronRight
                            className="h-3.5 w-3.5 shrink-0 text-ppf-mid/70 transition-transform group-hover:translate-x-0.5 group-hover:text-ppf-mid"
                            aria-hidden="true"
                          />
                        </button>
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
                            officer.appointmentCount >= 3 ? "positive" : "neutral"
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

          {pscs.length ? (
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-ppf-mid">
                <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
                Persons with significant control
              </h3>
              <ul className="divide-y divide-line border border-line">
                {pscs.map((psc, index) => (
                  <li
                    key={`${psc.name}-${index}`}
                    className="flex flex-wrap items-start justify-between gap-3 px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openPsc(psc)}
                          title="Inspect connected companies & charges on Companies House"
                          className="group inline-flex items-center gap-1 rounded-[2px] text-left text-sm font-semibold text-ppf-green underline decoration-ppf-mid/40 decoration-1 underline-offset-2 transition-colors hover:text-ppf-mid hover:decoration-ppf-mid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ppf-mid/40 active:opacity-80"
                        >
                          {psc.name}
                          <ChevronRight
                            className="h-3.5 w-3.5 shrink-0 text-ppf-mid/70 transition-transform group-hover:translate-x-0.5 group-hover:text-ppf-mid"
                            aria-hidden="true"
                          />
                        </button>
                        {psc.isNonUk ? (
                          <Pill tone="positive">Non-UK</Pill>
                        ) : null}
                        {psc.ceasedOn ? <Pill tone="neutral">Ceased</Pill> : null}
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

      <DecisionMakerPortfolioSheet
        open={open}
        onOpenChange={setOpen}
        selected={selected}
        onSelectPerson={setSelected}
        companyNumber={companyNumber}
        companyName={companyName}
        isDemo={isDemo}
      />
    </>
  );
}
