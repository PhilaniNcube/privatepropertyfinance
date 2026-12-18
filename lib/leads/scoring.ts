import type { ChargeItem } from "@/lib/companies-house/types";
import {
  accountsCategoryLabel,
  addMonthsIso,
  daysBetweenIso,
  formatDateUk,
  formatRelativeAge,
  monthsBetweenIso,
  parseDateOnly,
  todayIso,
} from "./format";
import type {
  ChargeSummary,
  ExitWindowSummary,
  FinanceLine,
  LeadFinderSettings,
  LeadPriority,
  LeadSignal,
  QualifiedCompany,
  ScoreBreakdownItem,
} from "./types";

function normalise(value?: string | null): string {
  return (value ?? "").trim().toLowerCase();
}

export function findWatchlistLender(
  personsEntitled: string[],
  settings: LeadFinderSettings,
): string | null {
  const lenders = settings.bridgingLenders
    .map((lender) => lender.trim())
    .filter(Boolean)
    .sort((left, right) => right.length - left.length);

  for (const lender of lenders) {
    const needle = normalise(lender);
    const match = personsEntitled.find((person) =>
      normalise(person).includes(needle),
    );
    if (match) return lender;
  }
  return null;
}

function toArray<T>(value: T | T[] | undefined | null): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

export type RawChargeInput = {
  id?: string;
  chargeCode?: string | null;
  status?: string | null;
  classification?: string | null;
  createdOn?: string | null;
  deliveredOn?: string | null;
  personsEntitled: string[];
  amountSecured?: string | null;
  securedDetailsType?: string | null;
  particularsDescription?: string | null;
  particularsFlags?: string[];
  chargeLink?: string | null;
  resolvedOn?: string | null;
};

export function toRawChargeInput(charge: ChargeItem): RawChargeInput {
  const securedDetails = toArray(charge.secured_details);
  const amountSecuredEntries = securedDetails.filter(
    (entry) => entry.type === "amount-secured" && entry.description?.trim(),
  );
  const obligationsEntries = securedDetails.filter(
    (entry) => entry.type === "obligations-secured" && entry.description?.trim(),
  );
  const fallbackSecuredEntries = securedDetails.filter((entry) =>
    entry.description?.trim(),
  );
  const selectedSecuredEntries = amountSecuredEntries.length
    ? amountSecuredEntries
    : obligationsEntries.length
      ? obligationsEntries
      : fallbackSecuredEntries;

  const uniqueSecuredDescriptions = Array.from(
    new Set(
      selectedSecuredEntries
        .map((entry) => entry.description?.trim())
        .filter((value): value is string => Boolean(value)),
    ),
  );

  const legacyAmount = charge.amount_secured?.trim();
  const amountSecured =
    legacyAmount ||
    (uniqueSecuredDescriptions.length
      ? uniqueSecuredDescriptions.join(" · ")
      : null);

  const securedDetailsType =
    selectedSecuredEntries[0]?.type?.trim() ??
    (legacyAmount ? "amount-secured" : null);

  const particularsList = toArray(charge.particulars);
  const particularsDescriptions = Array.from(
    new Set(
      particularsList
        .map((entry) => entry.description?.trim())
        .filter((value): value is string => Boolean(value)),
    ),
  );
  const flagSet = new Set<string>();
  particularsList.forEach((entry) => {
    if (entry.contains_fixed_charge) flagSet.add("Fixed charge");
    if (entry.contains_floating_charge) flagSet.add("Floating charge");
    if (entry.floating_charge_covers_all) flagSet.add("Covers all property");
    if (entry.contains_negative_pledge) flagSet.add("Negative pledge");
  });

  return {
    id: charge.id,
    chargeCode: charge.charge_code ?? null,
    status: charge.status ?? "unknown",
    classification: charge.classification?.description ?? null,
    createdOn: charge.created_on ?? null,
    deliveredOn: charge.delivered_on ?? null,
    personsEntitled: (charge.persons_entitled ?? [])
      .map((person) => person.name?.trim())
      .filter((name): name is string => Boolean(name)),
    amountSecured,
    securedDetailsType,
    particularsDescription: particularsDescriptions.length
      ? particularsDescriptions.join(" · ")
      : null,
    particularsFlags: Array.from(flagSet),
    chargeLink: charge.links?.self ?? null,
    resolvedOn: charge.resolved_on ?? charge.satisfied_on ?? null,
  };
}

export function enrichCharges(
  rawCharges: RawChargeInput[],
  settings: LeadFinderSettings,
  now: Date = new Date(),
): ChargeSummary[] {
  const today = todayIso(now);
  const windowStartMonths = Math.max(
    0,
    settings.bridgeTermMonths - settings.followUpLeadMonths,
  );

  return rawCharges
    .map((charge): ChargeSummary => {
      const status = charge.status ?? "unknown";
      const statusLower = status.toLowerCase();
      const isSatisfied =
        Boolean(charge.resolvedOn) ||
        statusLower === "satisfied" ||
        statusLower.includes("fully-satisfied") ||
        statusLower.includes("fully satisfied");
      const isActive =
        !isSatisfied &&
        (statusLower === "outstanding" ||
          statusLower === "part-satisfied" ||
          Boolean(charge.createdOn));

      const lenderMatch = findWatchlistLender(charge.personsEntitled, settings);
      const monthsOld = charge.createdOn
        ? monthsBetweenIso(charge.createdOn, today)
        : null;

      let estimatedMaturityDate: string | null = null;
      let exitWindowDate: string | null = null;
      let isInExitWindow = false;
      let isExitWindowUpcoming = false;
      let refinanceTermMonths: number | null = null;
      let refinanceWindowType: ChargeSummary["refinanceWindowType"] = null;
      let monthsUntilMaturity: number | null = null;
      let isCompletingWithin12Months = false;

      if (charge.createdOn) {
        if (lenderMatch) {
          refinanceTermMonths = settings.bridgeTermMonths;
          refinanceWindowType = "bridge";
          estimatedMaturityDate = addMonthsIso(
            charge.createdOn,
            settings.bridgeTermMonths,
          );
          exitWindowDate = addMonthsIso(charge.createdOn, windowStartMonths);
          monthsUntilMaturity = Math.round(
            daysBetweenIso(today, estimatedMaturityDate) / 30.4375,
          );
          isCompletingWithin12Months =
            isActive && monthsUntilMaturity >= -3 && monthsUntilMaturity <= 12;
          const afterWindowStart = today >= exitWindowDate;
          const beforeMaturity = today <= estimatedMaturityDate;
          isInExitWindow =
            isActive &&
            ((afterWindowStart && beforeMaturity) ||
              isCompletingWithin12Months);
          const daysUntilWindow = daysBetweenIso(today, exitWindowDate);
          isExitWindowUpcoming =
            isActive &&
            !isInExitWindow &&
            today < exitWindowDate &&
            daysUntilWindow <= 180;
        } else if (isActive && monthsOld != null) {
          if (monthsOld >= 12 && monthsOld <= 27) {
            refinanceTermMonths = 24;
            refinanceWindowType = "term-2y";
          } else if (monthsOld > 27 && monthsOld <= 39) {
            refinanceTermMonths = 36;
            refinanceWindowType = "term-3y";
          } else if (monthsOld >= 48 && monthsOld <= 63) {
            refinanceTermMonths = 60;
            refinanceWindowType = "term-5y";
          } else if (monthsOld < 12) {
            refinanceTermMonths = 24;
            refinanceWindowType = "term-2y";
            estimatedMaturityDate = addMonthsIso(charge.createdOn, 24);
            exitWindowDate = addMonthsIso(estimatedMaturityDate, -12);
            monthsUntilMaturity = Math.round(
              daysBetweenIso(today, estimatedMaturityDate) / 30.4375,
            );
            isCompletingWithin12Months = false;
            isExitWindowUpcoming = monthsOld >= 6;
          } else if (monthsOld > 39 && monthsOld < 48) {
            refinanceTermMonths = 60;
            refinanceWindowType = "term-5y";
            estimatedMaturityDate = addMonthsIso(charge.createdOn, 60);
            exitWindowDate = addMonthsIso(estimatedMaturityDate, -12);
            monthsUntilMaturity = Math.round(
              daysBetweenIso(today, estimatedMaturityDate) / 30.4375,
            );
            isCompletingWithin12Months = false;
            isExitWindowUpcoming = true;
          }

          if (refinanceTermMonths != null && !estimatedMaturityDate) {
            estimatedMaturityDate = addMonthsIso(
              charge.createdOn,
              refinanceTermMonths,
            );
            exitWindowDate = addMonthsIso(estimatedMaturityDate, -12);
            monthsUntilMaturity = Math.round(
              daysBetweenIso(today, estimatedMaturityDate) / 30.4375,
            );
            isCompletingWithin12Months =
              monthsUntilMaturity >= -3 && monthsUntilMaturity <= 12;
            isInExitWindow = isCompletingWithin12Months;
          }
        }
      }

      return {
        id: charge.id,
        chargeCode: charge.chargeCode ?? null,
        status,
        classification: charge.classification ?? null,
        createdOn: charge.createdOn ?? null,
        deliveredOn: charge.deliveredOn ?? null,
        resolvedOn: charge.resolvedOn ?? null,
        personsEntitled: charge.personsEntitled,
        lenderMatch,
        amountSecured: charge.amountSecured ?? null,
        securedDetailsType: charge.securedDetailsType ?? null,
        particularsDescription: charge.particularsDescription ?? null,
        particularsFlags: charge.particularsFlags ?? [],
        chargeLink: charge.chargeLink ?? null,
        monthsOld,
        estimatedMaturityDate,
        exitWindowDate,
        isWatchlistMatch: Boolean(lenderMatch),
        isActive,
        isInExitWindow,
        isExitWindowUpcoming,
        refinanceTermMonths,
        refinanceWindowType,
        monthsUntilMaturity,
        isCompletingWithin12Months,
      };
    })
    .sort((left, right) => {
      const leftDate = parseDateOnly(left.createdOn)?.getTime() ?? 0;
      const rightDate = parseDateOnly(right.createdOn)?.getTime() ?? 0;
      return rightDate - leftDate;
    });
}

export function selectPrimaryCharge(
  charges: ChargeSummary[],
): ChargeSummary | null {
  const activeWatchlist = charges.filter(
    (charge) => charge.isActive && charge.isWatchlistMatch,
  );
  if (activeWatchlist.length === 0) return null;

  const rank = (charge: ChargeSummary): number => {
    if (charge.isInExitWindow) return 0;
    if (charge.isExitWindowUpcoming) return 1;
    if (charge.monthsOld != null && charge.monthsOld <= 24) return 2;
    return 3;
  };

  return [...activeWatchlist].sort((left, right) => {
    const rankDiff = rank(left) - rank(right);
    if (rankDiff !== 0) return rankDiff;
    const leftMonths = left.monthsOld ?? 99;
    const rightMonths = right.monthsOld ?? 99;
    return rightMonths - leftMonths;
  })[0];
}

export function formatRefinanceTermLabel(
  charge: Pick<ChargeSummary, "refinanceWindowType" | "refinanceTermMonths">,
): string | undefined {
  if (charge.refinanceWindowType === "bridge") {
    return `${charge.refinanceTermMonths ?? 12}m bridge`;
  }
  if (charge.refinanceWindowType === "term-2y") return "2yr term";
  if (charge.refinanceWindowType === "term-3y") return "3yr term";
  if (charge.refinanceWindowType === "term-5y") return "5yr term";
  return undefined;
}

export function selectRefinanceCharge(
  charges: ChargeSummary[],
): ChargeSummary | null {
  const completing = charges.filter(
    (charge) => charge.isActive && charge.isCompletingWithin12Months === true,
  );
  if (completing.length === 0) return null;

  return [...completing].sort((left, right) => {
    const watchDiff =
      (left.isWatchlistMatch ? 0 : 1) - (right.isWatchlistMatch ? 0 : 1);
    if (watchDiff !== 0) return watchDiff;

    const leftMonths = left.monthsUntilMaturity ?? 99;
    const rightMonths = right.monthsUntilMaturity ?? 99;
    const leftUpcoming = leftMonths >= 0;
    const rightUpcoming = rightMonths >= 0;
    if (leftUpcoming !== rightUpcoming) return leftUpcoming ? -1 : 1;
    if (leftUpcoming) return leftMonths - rightMonths;
    return rightMonths - leftMonths;
  })[0];
}

export function buildExitWindowSummary(
  charge: ChargeSummary | null,
): ExitWindowSummary | null {
  if (
    !charge ||
    !charge.isActive ||
    !charge.createdOn ||
    !charge.exitWindowDate ||
    !charge.estimatedMaturityDate
  ) {
    return null;
  }
  return {
    lenderName:
      charge.lenderMatch ?? charge.personsEntitled[0] ?? "Existing lender",
    createdOn: charge.createdOn,
    exitWindowDate: charge.exitWindowDate,
    estimatedMaturityDate: charge.estimatedMaturityDate,
    chargeCode: charge.chargeCode,
    inWindow: Boolean(
      charge.isInExitWindow || charge.isCompletingWithin12Months,
    ),
    termLabel: formatRefinanceTermLabel(charge),
    monthsUntilMaturity: charge.monthsUntilMaturity ?? null,
  };
}

export function priorityForScore(score: number): LeadPriority {
  if (score >= 75) return "hot";
  if (score >= 50) return "warm";
  return "cold";
}

type ScoreItemInput = {
  key: string;
  label: string;
  points: number;
  reason: string;
};

function item({
  key,
  label,
  points,
  reason,
}: ScoreItemInput): ScoreBreakdownItem {
  return {
    key,
    label,
    points,
    reason,
    tone: points > 0 ? "positive" : points < 0 ? "negative" : "neutral",
  };
}

function hasAnySic(sicCodes: string[], targets: string[]): boolean {
  return targets.some((target) => sicCodes.includes(target));
}

function buildSignals(
  company: QualifiedCompany,
  financeLine: FinanceLine,
  now: Date,
): LeadSignal[] {
  const signals: LeadSignal[] = [];
  const today = todayIso(now);
  const ageDays = company.incorporatedAt
    ? Math.max(0, daysBetweenIso(company.incorporatedAt, today))
    : null;
  const activeOfficers = company.officers.filter((officer) => officer.active);

  if (company.nonUkResidency) {
    signals.push({
      key: "non-uk",
      label: "Overseas decision maker",
      detail: company.nonUkCountries.length
        ? company.nonUkCountries.join(", ")
        : "Non-UK residency recorded on officer/PSC register",
      tone: "positive",
    });
  }

  if (company.serialDeveloper) {
    signals.push({
      key: "serial",
      label: "Serial developer / portfolio operator",
      detail: `${company.maxAppointments} appointments on record for the most active director`,
      tone: "positive",
    });
  }

  if (company.companyType === "registered-overseas-entity") {
    signals.push({
      key: "overseas-entity",
      label: "Registered overseas entity",
      detail: "Overseas entity registered with Companies House",
      tone: "info",
    });
  }

  if (
    company.incorporatedAt &&
    ageDays != null &&
    ageDays <= 180 &&
    (financeLine === "development-finance" ||
      financeLine === "foreign-national-buy-to-let-mortgages")
  ) {
    signals.push({
      key: "fresh",
      label: "New incorporation",
      detail: formatRelativeAge(company.incorporatedAt, now),
      tone: "positive",
    });
  }

  if (company.watchlistCharge) {
    const charge = company.watchlistCharge;
    signals.push({
      key: "watchlist-charge",
      label: "Watchlist lender charge",
      detail: `${charge.lenderMatch} · ${charge.status}${charge.createdOn ? ` · created ${formatDateUk(charge.createdOn)}` : ""}`,
      tone: "positive",
    });
  }

  if (company.estimatedExitWindow) {
    const exit = company.estimatedExitWindow;
    const termSuffix = exit.termLabel ? ` (${exit.termLabel})` : "";
    if (!company.watchlistCharge && exit.inWindow) {
      signals.push({
        key: "exit-window",
        label: "Refinance window (≤12m)",
        detail: `${exit.lenderName}${termSuffix} · est. maturity ${formatDateUk(exit.estimatedMaturityDate)}`,
        tone: "positive",
      });
    } else if (exit.inWindow) {
      signals.push({
        key: "exit-window",
        label: "Bridge exit window open",
        detail: `${exit.lenderName}${termSuffix} · est. maturity ${formatDateUk(exit.estimatedMaturityDate)}`,
        tone: "positive",
      });
    } else if (company.watchlistCharge?.isExitWindowUpcoming) {
      const daysUntil = daysBetweenIso(today, exit.exitWindowDate);
      signals.push({
        key: "exit-window",
        label: "Exit window approaching",
        detail: `${exit.lenderName}${termSuffix} · opens in ${daysUntil} days · est. maturity ${formatDateUk(exit.estimatedMaturityDate)}`,
        tone: "positive",
      });
    } else {
      signals.push({
        key: "exit-window",
        label: "Short-term charge tracked",
        detail: `${exit.lenderName}${termSuffix} · est. maturity ${formatDateUk(exit.estimatedMaturityDate)}`,
        tone: "info",
      });
    }
  }

  if (
    company.activeChargeCount > 0 &&
    !company.watchlistCharge &&
    !company.estimatedExitWindow?.inWindow
  ) {
    const lenderNames = Array.from(
      new Set(
        company.charges
          .filter((charge) => charge.isActive)
          .flatMap((charge) => charge.personsEntitled),
      ),
    ).slice(0, 3);
    signals.push({
      key: "active-charge",
      label: "Existing charge on record",
      detail: lenderNames.length ? lenderNames.join(", ") : "Active charge registered",
      tone: "info",
    });
  }

  const accounts = company.accountsCategory?.toLowerCase() ?? "";
  if (
    ["small", "full", "medium", "group", "total-exemption-full"].includes(
      accounts,
    )
  ) {
    signals.push({
      key: "accounts",
      label: "Filed accounts",
      detail: accountsCategoryLabel(company.accountsCategory),
      tone: "positive",
    });
  } else if (accounts === "dormant") {
    signals.push({
      key: "dormant",
      label: "Dormant accounts",
      detail: "Dormant company — verify trading activity before outreach",
      tone: "warning",
    });
  }

  const sharedOfficeCount = company.sharedOfficeCount ?? 1;
  if (sharedOfficeCount > 1) {
    signals.push({
      key: "shared-office",
      label: "Shared registered office",
      detail: `Same address as ${sharedOfficeCount - 1} other result${sharedOfficeCount - 1 === 1 ? "" : "s"} — likely a formation agent or accountant. Verify before treating as separate borrowers.`,
      tone: "warning",
    });
  }

  if (activeOfficers.length === 0) {
    signals.push({
      key: "no-officers",
      label: "No active officers found",
      detail: "Check Companies House filing history manually",
      tone: "warning",
    });
  }

  if (
    financeLine === "foreign-national-buy-to-let-mortgages" &&
    !company.nonUkResidency
  ) {
    signals.push({
      key: "no-non-uk",
      label: "No non-UK residency detected",
      detail: "Directors and PSCs show UK or unknown residence — verify before outreach",
      tone: "warning",
    });
  }

  return signals.slice(0, 8);
}

export function scoreLead(
  company: QualifiedCompany,
  financeLine: FinanceLine,
  settings: LeadFinderSettings,
  now: Date = new Date(),
): {
  score: number;
  priority: LeadPriority;
  breakdown: ScoreBreakdownItem[];
  signals: LeadSignal[];
} {
  const today = todayIso(now);
  const breakdown: ScoreBreakdownItem[] = [];

  const ageDays = company.incorporatedAt
    ? Math.max(0, daysBetweenIso(company.incorporatedAt, today))
    : null;
  const yearsOld = ageDays != null ? ageDays / 365.25 : 0;
  const accounts = company.accountsCategory?.toLowerCase() ?? "";
  const propertySic = hasAnySic(company.sicCodes, ["68100", "68209", "68201"]);
  const developmentSic = hasAnySic(company.sicCodes, ["41100", "41202"]);
  const serialPoints =
    company.maxAppointments >= 5
      ? 25
      : company.maxAppointments >= 3
        ? 18
        : company.maxAppointments >= 2
          ? 8
          : 0;
  const activeOfficerCount = company.officers.filter(
    (officer) => officer.active,
  ).length;
  const activePscCount = company.pscs.filter((psc) => !psc.ceasedOn).length;
  const decisionMakerCount = activeOfficerCount + activePscCount;
  const coveragePoints = decisionMakerCount >= 2 ? 6 : 0;
  const refinanceCharge = selectRefinanceCharge(company.charges);

  const add = (input: ScoreItemInput) => {
    if (input.points === 0) return;
    breakdown.push(item(input));
  };

  // Shared decision-maker quality signals.
  if (company.maxAppointments >= 2) {
    add({
      key: "serial",
      label: "Serial developer / portfolio operator",
      points: serialPoints,
      reason: `Most active director has ${company.maxAppointments} appointments on record.`,
    });
  }
  if (company.nonUkResidency) {
    const isForeignBtl =
      financeLine === "foreign-national-buy-to-let-mortgages";
    add({
      key: "non-uk",
      label: isForeignBtl
        ? "Non-UK resident director or PSC"
        : "Overseas decision maker",
      points: isForeignBtl ? 30 : 12,
      reason: company.nonUkCountries.length
        ? `Overseas residency/nationality recorded: ${company.nonUkCountries.join(", ")}.`
        : "Non-UK residency recorded on officer/PSC register.",
    });
  }
  if (coveragePoints > 0) {
    add({
      key: "coverage",
      label: "Decision-maker coverage",
      points: coveragePoints,
      reason: `${activeOfficerCount} active officer${activeOfficerCount === 1 ? "" : "s"} and ${activePscCount} active PSC${activePscCount === 1 ? "" : "s"} give multiple routes to the borrower.`,
    });
  }

  if (financeLine === "development-finance") {
    if (hasAnySic(company.sicCodes, ["41100", "41202"])) {
      add({
        key: "development-sic",
        label: "Development SPV SIC fit",
        points: 20,
        reason: `Primary development SIC code on record (${company.sicCodes.filter((code) => ["41100", "41202"].includes(code)).join(", ")}).`,
      });
    } else if (propertySic) {
      add({
        key: "property-sic",
        label: "Property SPV SIC fit",
        points: 15,
        reason: `Property company SIC codes (${company.sicCodes.filter((code) => ["68100", "68209", "68201"].includes(code)).join(", ")}).`,
      });
    }

    if (ageDays != null) {
      if (ageDays <= 60) {
        add({
          key: "fresh",
          label: "Freshly incorporated SPV",
          points: 15,
          reason: `Incorporated ${ageDays} day${ageDays === 1 ? "" : "s"} ago — early in the project lifecycle.`,
        });
      } else if (ageDays <= 180) {
        add({
          key: "fresh",
          label: "Recent incorporation",
          points: 10,
          reason: `Incorporated ${ageDays} days ago — within the last six months.`,
        });
      } else if (ageDays <= 365) {
        add({
          key: "fresh",
          label: "Young company",
          points: 5,
          reason: "Incorporated within the last 12 months.",
        });
      }
    }

    if (refinanceCharge) {
      const term = formatRefinanceTermLabel(refinanceCharge);
      add({
        key: "refinance-window",
        label: "Existing charge completing within 12 months",
        points: 12,
        reason: `${refinanceCharge.lenderMatch ?? refinanceCharge.personsEntitled[0] ?? "Existing lender"}${term ? ` (${term})` : ""} — est. maturity ${formatDateUk(refinanceCharge.estimatedMaturityDate)}.`,
      });
    } else if (company.activeChargeCount > 0) {
      add({
        key: "existing-debt",
        label: "Existing active charge",
        points: 5,
        reason: `${company.activeChargeCount} active charge${company.activeChargeCount === 1 ? "" : "s"} on the register.`,
      });
    }
  }

  if (financeLine === "foreign-national-buy-to-let-mortgages") {
    if (company.companyType === "registered-overseas-entity") {
      add({
        key: "overseas-entity",
        label: "Registered overseas entity",
        points: 20,
        reason: "Company type matches registered-overseas-entity.",
      });
    } else if (propertySic) {
      add({
        key: "property-spv",
        label: "UK property SPV",
        points: 15,
        reason: `Property SIC codes (${company.sicCodes.filter((code) => ["68100", "68209", "68201"].includes(code)).join(", ")}).`,
      });
    }

    if (ageDays != null) {
      if (ageDays <= 60) {
        add({
          key: "fresh",
          label: "Newly formed property SPV",
          points: 15,
          reason: `Incorporated ${ageDays} day${ageDays === 1 ? "" : "s"} ago.`,
        });
      } else if (ageDays <= 180) {
        add({
          key: "fresh",
          label: "Recent property SPV",
          points: 10,
          reason: `Incorporated ${ageDays} days ago.`,
        });
      } else if (ageDays <= 365) {
        add({
          key: "fresh",
          label: "Young property SPV",
          points: 5,
          reason: "Incorporated within the last 12 months.",
        });
      }
    }

    if (refinanceCharge) {
      const term = formatRefinanceTermLabel(refinanceCharge);
      add({
        key: "refinance-window",
        label: "Existing charge completing within 12 months",
        points: 14,
        reason: `${refinanceCharge.lenderMatch ?? refinanceCharge.personsEntitled[0] ?? "Existing lender"}${term ? ` (${term})` : ""} — est. maturity ${formatDateUk(refinanceCharge.estimatedMaturityDate)}.`,
      });
    } else if (company.activeChargeCount > 0) {
      add({
        key: "existing-debt",
        label: "Existing charge to refinance",
        points: 6,
        reason: `${company.activeChargeCount} active charge${company.activeChargeCount === 1 ? "" : "s"} on the register.`,
      });
    }
  }

  if (financeLine === "bridging-loans") {
    if (propertySic || developmentSic) {
      add({
        key: "property-security",
        label: "Property security fit",
        points: 10,
        reason: `Property or development SIC codes (${company.sicCodes.filter((code) => ["41100", "41202", "68100", "68209", "68201"].includes(code)).join(", ")}).`,
      });
    }
    if (company.activeChargeCount > 0) {
      add({
        key: "active-charge",
        label: "Active charge registered",
        points: company.activeChargeCount >= 2 ? 14 : 10,
        reason: `${company.activeChargeCount} active charge${company.activeChargeCount === 1 ? "" : "s"} on the register.`,
      });
    }
    if (company.watchlistCharge) {
      const charge = company.watchlistCharge;
      add({
        key: "watchlist-lender",
        label: "Watchlist bridging lender",
        points: 22,
        reason: `${charge.lenderMatch} appears as a person entitled on an active charge.`,
      });
      if (charge.isInExitWindow) {
        add({
          key: "exit-timing",
          label: "Exit window open",
          points: 18,
          reason: `Charge is around ${charge.monthsOld ?? "several"} months old; estimated exit/maturity ${formatDateUk(charge.estimatedMaturityDate)} (${settings.bridgeTermMonths}-month assumed term).`,
        });
      } else if (charge.isExitWindowUpcoming) {
        const daysUntil = charge.exitWindowDate
          ? daysBetweenIso(today, charge.exitWindowDate)
          : null;
        add({
          key: "exit-timing",
          label: "Exit window approaching",
          points: 12,
          reason: `Follow-up window opens ${charge.exitWindowDate ? formatDateUk(charge.exitWindowDate) : "soon"}${daysUntil != null ? ` (${daysUntil} days)` : ""} — estimated maturity ${formatDateUk(charge.estimatedMaturityDate)}.`,
        });
      } else if (charge.monthsOld != null && charge.monthsOld <= 2) {
        add({
          key: "exit-timing",
          label: "Newly registered short-term charge",
          points: 4,
          reason: "Charge registered in the last two months — monitor as an early refinance signal.",
        });
      } else if (
        charge.monthsOld != null &&
        charge.monthsOld > settings.bridgeTermMonths
      ) {
        add({
          key: "exit-timing",
          label: "Seasoned short-term charge",
          points: 4,
          reason: `Charge is ${charge.monthsOld} months old — term may have expired or been extended; worth a refinance conversation.`,
        });
      }
    } else if (refinanceCharge) {
      const term = formatRefinanceTermLabel(refinanceCharge);
      add({
        key: "refinance-window",
        label: "Charge completing within 12 months",
        points: 14,
        reason: `${refinanceCharge.personsEntitled[0] ?? "Existing lender"}${term ? ` (${term})` : ""} — est. maturity ${formatDateUk(refinanceCharge.estimatedMaturityDate)}.`,
      });
    }
  }

  if (financeLine === "commercial-mortgages") {
    if (propertySic) {
      add({
        key: "commercial-property-sic",
        label: "Commercial property SIC fit",
        points: 8,
        reason: `Property company SIC codes (${company.sicCodes.filter((code) => ["68100", "68209", "68201"].includes(code)).join(", ")}).`,
      });
    }
    if (yearsOld >= 3) {
      add({
        key: "established",
        label: "Established trading history",
        points: 15,
        reason: `${yearsOld.toFixed(1)} years since incorporation.`,
      });
    } else if (yearsOld >= 2) {
      add({
        key: "established",
        label: "Two-year track record",
        points: 10,
        reason: `${yearsOld.toFixed(1)} years since incorporation.`,
      });
    }

    if (
      ["small", "full", "medium", "group", "total-exemption-full"].includes(
        accounts,
      )
    ) {
      add({
        key: "accounts",
        label: "Filed accounts (SMALL/FULL or better)",
        points: 15,
        reason: `${accountsCategoryLabel(company.accountsCategory)} filed — useful for credit assessment.`,
      });
    } else if (accounts === "micro-entity") {
      add({
        key: "accounts",
        label: "Micro-entity accounts filed",
        points: 8,
        reason: "Micro-entity accounts filed — some credit information available.",
      });
    } else if (accounts === "dormant") {
      add({
        key: "dormant",
        label: "Dormant accounts",
        points: -10,
        reason: "Dormant accounts suggest no active trading or property activity.",
      });
    } else if (accounts && accounts !== "accounts-type-unknown") {
      add({
        key: "accounts",
        label: "Accounts filed",
        points: 4,
        reason: `${accountsCategoryLabel(company.accountsCategory)} on record.`,
      });
    }

    if (company.activeChargeCount > 0) {
      add({
        key: "existing-debt",
        label: "Existing security / debt to refinance",
        points: company.activeChargeCount >= 2 ? 16 : 12,
        reason: `${company.activeChargeCount} active charge${company.activeChargeCount === 1 ? "" : "s"} on the register.`,
      });
    }
    if (refinanceCharge) {
      const term = formatRefinanceTermLabel(refinanceCharge);
      add({
        key: "refinance-window",
        label: "Refinance window (≤12 months)",
        points: 15,
        reason: `${refinanceCharge.lenderMatch ?? refinanceCharge.personsEntitled[0] ?? "Existing lender"}${term ? ` (${term})` : ""} — est. maturity ${formatDateUk(refinanceCharge.estimatedMaturityDate)}.`,
      });
    }
  }

  const rawScore = breakdown.reduce((total, entry) => total + entry.points, 0);
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));
  const signals = buildSignals(company, financeLine, now);

  return {
    score,
    priority: priorityForScore(score),
    breakdown,
    signals,
  };
}

export function buildOutreachBrief(
  company: QualifiedCompany & {
    financeLine: FinanceLine;
    score: number;
    priority: LeadPriority;
    signals: LeadSignal[];
    playbook?: string;
  },
  settings: LeadFinderSettings,
  now: Date = new Date(),
): string {
  const lines: string[] = [];
  lines.push(`Company: ${company.companyName}`);
  lines.push(`Companies House no: ${company.companyNumber}`);
  lines.push(
    `Finance line: ${company.financeLine.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`,
  );
  lines.push(
    `Lead score: ${company.score}/100 (${company.priority === "hot" ? "Hot" : company.priority === "warm" ? "Warm" : "Nurture"})`,
  );
  if (company.incorporatedAt) {
    lines.push(
      `Incorporated: ${formatDateUk(company.incorporatedAt)} (${formatRelativeAge(company.incorporatedAt, now)})`,
    );
  }
  if (company.registeredOffice) {
    lines.push(`Registered office: ${company.registeredOffice}`);
  }
  if (company.sicCodes.length) {
    lines.push(`SIC codes: ${company.sicCodes.join(", ")}`);
  }

  lines.push("");
  lines.push("Why this lead:");
  if (company.signals.length) {
    company.signals.forEach((signal) => {
      lines.push(`- ${signal.label}: ${signal.detail}`);
    });
  } else {
    lines.push("- No standout signals; qualify manually.");
  }

  lines.push("");
  lines.push("Decision makers:");
  const activeOfficers = company.officers.filter((officer) => officer.active);
  if (activeOfficers.length) {
    activeOfficers.slice(0, 5).forEach((officer) => {
      const location =
        officer.countryOfResidence || officer.nationality || "location unknown";
      const appointments =
        officer.appointmentCount != null
          ? `, ${officer.appointmentCount} appointments`
          : "";
      lines.push(
        `- ${officer.name} — ${officer.role}, ${location}${appointments}`,
      );
    });
  } else {
    lines.push("- No active officers returned by Companies House.");
  }
  if (company.pscs.length) {
    company.pscs.slice(0, 3).forEach((psc) => {
      const location = psc.countryOfResidence || psc.nationality || "location unknown";
      lines.push(`- PSC: ${psc.name} (${location})`);
    });
  }

  lines.push("");
  lines.push("Charges & timing:");
  if (company.charges.length) {
    company.charges.slice(0, 4).forEach((charge) => {
      const lenders = charge.personsEntitled.join(", ") || "Lender unknown";
      const termLabel = formatRefinanceTermLabel(charge);
      const maturity = charge.estimatedMaturityDate
        ? `, est. ${termLabel ? `${termLabel} ` : ""}maturity ${formatDateUk(charge.estimatedMaturityDate)}`
        : "";
      const completing = charge.isCompletingWithin12Months ? " [≤12m]" : "";
      lines.push(
        `- ${lenders} — ${charge.status}${charge.createdOn ? `, created ${formatDateUk(charge.createdOn)}` : ""}${maturity}${charge.isWatchlistMatch ? " [watchlist match]" : ""}${completing}`,
      );
    });
  } else {
    lines.push("- No charges on record.");
  }

  lines.push("");
  lines.push("Suggested opening:");
  if (company.estimatedExitWindow?.inWindow) {
    const exit = company.estimatedExitWindow;
    const termPart = exit.termLabel ? ` (${exit.termLabel})` : "";
    lines.push(
      `Ask whether they have reviewed refinance options for the ${exit.lenderName}${termPart} facility ahead of its estimated ${formatDateUk(exit.estimatedMaturityDate)} completion — we may be able to secure a cheaper rate or smoother exit.`,
    );
  } else if (
    company.financeLine === "foreign-national-buy-to-let-mortgages" &&
    company.nonUkResidency
  ) {
    lines.push(
      `Overseas director/PSC (${company.nonUkCountries.join(", ") || "non-UK"}) — lead with our Manchester + Dubai support and lender appetite for foreign nationals and UK SPVs.`,
    );
  } else if (company.financeLine === "development-finance") {
    lines.push(
      "New development SPV — ask about site control, planning position, build cost and expected GDV, plus exit route.",
    );
  } else {
    lines.push(
      "Established property company — ask about current facilities, upcoming refinance dates and acquisition plans.",
    );
  }

  lines.push("");
  lines.push(
    `Compliance: B2B legitimate-interest outreach only. Honour opt-outs/suppression immediately. Estimated bridge maturity assumes a ${settings.bridgeTermMonths}-month term from charge creation. Companies House does not provide contact details; enrich separately and verify before sending.`,
  );

  return lines.join("\n");
}
