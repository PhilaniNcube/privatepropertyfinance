import {
  CompaniesHouseError,
  getCompanyCharges,
  getOfficerAppointments,
  getRateLimitStatus,
  isCompaniesHouseConfigured,
  searchOfficers,
} from "@/lib/companies-house/client";
import type {
  CompaniesHouseAddress,
  OfficerAppointmentItem,
  OfficerAppointmentsResponse,
} from "@/lib/companies-house/types";
import { buildDemoRecords } from "./demo-data";
import {
  addMonthsIso,
  daysAgoIso,
  findMatchingOfficerForPsc,
  joinAddressParts,
  normalizePersonName,
  todayIso,
} from "./format";
import { enrichCharges, toRawChargeInput, type RawChargeInput } from "./scoring";
import type {
  ChargeSummary,
  CompanyChargesLookupResponse,
  DecisionMakerCompanyRole,
  DecisionMakerConnectedCompany,
  DecisionMakerPortfolioResponse,
  DecisionMakerPortfolioSummary,
  DecisionMakerSearchCandidate,
  LeadFinderSettings,
} from "./types";

const OFFICER_ID_PATTERN = /^[A-Za-z0-9_-]{4,80}$/;
const AUTO_CHARGE_CHECK_CAP = 12;
const RATE_BUFFER = 15;
const CHARGE_BATCH_SIZE = 4;

export { findMatchingOfficerForPsc, normalizePersonName };

export function extractOfficerIdFromPath(path?: string | null): string | null {
  if (!path) return null;
  const match = path.match(/\/officers\/([^/]+)\/appointments/i);
  if (!match?.[1]) return null;
  const decoded = decodeURIComponent(match[1]).trim();
  return OFFICER_ID_PATTERN.test(decoded) ? decoded : null;
}

function addressSnippet(address?: CompaniesHouseAddress | null): string | null {
  if (!address) return null;
  const joined = joinAddressParts([
    address.premises,
    address.address_line_1,
    address.locality,
    address.postal_code,
    address.country,
  ]);
  return joined || null;
}

function sortChargesForPortfolio(charges: ChargeSummary[]): ChargeSummary[] {
  return [...charges].sort((left, right) => {
    if (left.isActive !== right.isActive) return left.isActive ? -1 : 1;
    return (right.createdOn ?? "").localeCompare(left.createdOn ?? "");
  });
}

function computeSummary(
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

function buildDemoPortfolioCompanies(
  personName: string,
  currentCompanyNumber: string | undefined,
  settings: LeadFinderSettings,
  now: Date,
): DecisionMakerConnectedCompany[] {
  const normalizedTarget = normalizePersonName(personName);
  const demoRecords = buildDemoRecords(now);
  const monthsAgo = (months: number, extraDays = 0) =>
    daysAgoIso(
      extraDays,
      new Date(`${addMonthsIso(todayIso(now), -months)}T00:00:00.000Z`),
    );

  const companies: DecisionMakerConnectedCompany[] = [];
  const seenNumbers = new Set<string>();

  for (const record of demoRecords) {
    const matchingOfficers = record.officers.filter(
      (officer) => normalizePersonName(officer.name) === normalizedTarget,
    );
    const matchingPscs = record.pscs.filter(
      (psc) => normalizePersonName(psc.name) === normalizedTarget,
    );
    if (!matchingOfficers.length && !matchingPscs.length) continue;

    seenNumbers.add(record.search.companyNumber.toUpperCase());
    const roles: DecisionMakerCompanyRole[] = matchingOfficers.length
      ? matchingOfficers.map((officer) => ({
          role: officer.role,
          appointedOn: officer.appointedOn ?? null,
          resignedOn: null,
          active: true,
          occupation: officer.occupation ?? null,
        }))
      : [
          {
            role: "person-with-significant-control",
            appointedOn: matchingPscs[0]?.notifiedOn ?? null,
            resignedOn: null,
            active: true,
            occupation: null,
          },
        ];

    const charges = sortChargesForPortfolio(
      enrichCharges(record.charges, settings, now),
    );
    const outstandingChargesCount = charges.filter((c) => c.isActive).length;
    const satisfiedChargesCount = charges.length - outstandingChargesCount;
    const watchlistMatchCount = charges.filter(
      (c) => c.isActive && c.isWatchlistMatch,
    ).length;

    companies.push({
      companyNumber: record.search.companyNumber,
      companyName: record.search.companyName,
      companyStatus: record.search.companyStatus,
      isCurrentLeadCompany:
        Boolean(currentCompanyNumber) &&
        record.search.companyNumber.toUpperCase() ===
          currentCompanyNumber!.trim().toUpperCase(),
      hasActiveRole: true,
      roles,
      chargesStatus: "loaded",
      totalChargesCount: charges.length,
      outstandingChargesCount,
      satisfiedChargesCount,
      watchlistMatchCount,
      charges,
    });
  }

  const slug = (personName || "director")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 6)
    .padEnd(4, "X");
  const surname =
    personName.trim().split(/\s+/).slice(-1)[0]?.replace(/[^A-Za-z]/g, "") ||
    "Holdings";

  const illustrativeSpvs: Array<{
    companyNumber: string;
    companyName: string;
    companyStatus: string;
    role: string;
    appointedOn: string;
    resignedOn?: string | null;
    rawCharges: RawChargeInput[];
  }> = [
    {
      companyNumber: `DEMO-${slug}-01`,
      companyName: `${surname} Regional Developments Ltd`,
      companyStatus: "active",
      role: "director",
      appointedOn: monthsAgo(28),
      rawCharges: [
        {
          id: `demo-spv-${slug}-1a`,
          chargeCode: "0002",
          status: "outstanding",
          classification: "A registered charge",
          createdOn: monthsAgo(10, 4),
          deliveredOn: monthsAgo(10, 2),
          personsEntitled: ["Together Commercial Finance Ltd"],
          amountSecured: "GBP 1,450,000",
          securedDetailsType: "amount-secured",
          particularsDescription:
            "First legal mortgage over freehold land and buildings at Plot 4, Regent Road, Salford together with fixed and floating security.",
          particularsFlags: [
            "Fixed charge",
            "Floating charge",
            "Negative pledge",
          ],
        },
        {
          id: `demo-spv-${slug}-1b`,
          chargeCode: "0001",
          status: "fully-satisfied",
          classification: "A registered charge",
          createdOn: monthsAgo(26),
          deliveredOn: monthsAgo(26),
          resolvedOn: monthsAgo(10, 4),
          personsEntitled: ["Octopus Real Estate"],
          amountSecured: "GBP 820,000",
          securedDetailsType: "amount-secured",
        },
      ],
    },
    {
      companyNumber: `DEMO-${slug}-02`,
      companyName: `${surname} Commercial Assets SPV Ltd`,
      companyStatus: "active",
      role: "director",
      appointedOn: monthsAgo(41),
      rawCharges: [
        {
          id: `demo-spv-${slug}-2a`,
          chargeCode: "0001",
          status: "outstanding",
          classification: "A registered charge",
          createdOn: monthsAgo(16),
          deliveredOn: monthsAgo(16),
          personsEntitled: ["Shawbrook Bank Limited"],
          amountSecured:
            "All monies due or to become due from the company to the chargee on any account whatsoever",
          securedDetailsType: "amount-secured",
          particularsDescription:
            "Fixed charge over all freehold and leasehold property and floating charge over all undertaking and assets.",
          particularsFlags: [
            "Fixed charge",
            "Floating charge",
            "Covers all property",
            "Negative pledge",
          ],
        },
      ],
    },
    {
      companyNumber: `DEMO-${slug}-03`,
      companyName: `${surname} Phase Two Living Ltd`,
      companyStatus: "active",
      role: "director",
      appointedOn: monthsAgo(7),
      rawCharges: [],
    },
  ];

  for (const spv of illustrativeSpvs) {
    if (seenNumbers.has(spv.companyNumber.toUpperCase())) continue;
    const charges = sortChargesForPortfolio(
      enrichCharges(spv.rawCharges, settings, now),
    );
    const outstandingChargesCount = charges.filter((c) => c.isActive).length;
    const satisfiedChargesCount = charges.length - outstandingChargesCount;
    const watchlistMatchCount = charges.filter(
      (c) => c.isActive && c.isWatchlistMatch,
    ).length;

    companies.push({
      companyNumber: spv.companyNumber,
      companyName: spv.companyName,
      companyStatus: spv.companyStatus,
      isCurrentLeadCompany: false,
      hasActiveRole: !spv.resignedOn,
      roles: [
        {
          role: spv.role,
          appointedOn: spv.appointedOn,
          resignedOn: spv.resignedOn ?? null,
          active: !spv.resignedOn,
          occupation: "Property developer",
        },
      ],
      chargesStatus: "loaded",
      totalChargesCount: charges.length,
      outstandingChargesCount,
      satisfiedChargesCount,
      watchlistMatchCount,
      charges,
    });
  }

  return companies;
}

function groupAppointmentsByCompany(
  items: OfficerAppointmentItem[],
  currentCompanyNumber?: string,
): DecisionMakerConnectedCompany[] {
  const byNumber = new Map<string, DecisionMakerConnectedCompany>();
  const normalizedCurrent = currentCompanyNumber?.trim().toUpperCase() || null;

  for (const item of items) {
    const companyNumber = (
      item.appointed_to?.company_number ??
      item.company_number ??
      ""
    ).trim();
    if (!companyNumber) continue;

    const key = companyNumber.toUpperCase();
    const companyName = (
      item.appointed_to?.company_name ??
      item.company_name ??
      `Company ${companyNumber}`
    ).trim();
    const companyStatus =
      item.appointed_to?.company_status ?? item.company_status ?? null;

    const roleEntry: DecisionMakerCompanyRole = {
      role: item.officer_role?.trim() || "officer",
      appointedOn: item.appointed_on ?? null,
      resignedOn: item.resigned_on ?? null,
      active: !item.resigned_on,
      occupation: item.occupation ?? null,
    };

    const existing = byNumber.get(key);
    if (existing) {
      existing.roles.push(roleEntry);
      if (roleEntry.active) existing.hasActiveRole = true;
      if (!existing.companyStatus && companyStatus) {
        existing.companyStatus = companyStatus;
      }
    } else {
      byNumber.set(key, {
        companyNumber,
        companyName,
        companyStatus,
        isCurrentLeadCompany: Boolean(
          normalizedCurrent && key === normalizedCurrent,
        ),
        hasActiveRole: roleEntry.active,
        roles: [roleEntry],
        chargesStatus: "not_checked",
        totalChargesCount: null,
        outstandingChargesCount: 0,
        satisfiedChargesCount: 0,
        watchlistMatchCount: 0,
        charges: [],
      });
    }
  }

  const latestAppointed = (company: DecisionMakerConnectedCompany): string =>
    company.roles.reduce(
      (latest, role) =>
        (role.appointedOn ?? "") > latest ? (role.appointedOn ?? "") : latest,
      "",
    );

  const isCompanyActive = (company: DecisionMakerConnectedCompany): boolean =>
    !company.companyStatus || company.companyStatus.toLowerCase() === "active";

  return Array.from(byNumber.values()).sort((left, right) => {
    const leftActive = isCompanyActive(left);
    const rightActive = isCompanyActive(right);
    if (leftActive !== rightActive) return leftActive ? -1 : 1;

    if (left.hasActiveRole !== right.hasActiveRole) {
      return left.hasActiveRole ? -1 : 1;
    }

    if (left.isCurrentLeadCompany !== right.isCurrentLeadCompany) {
      return left.isCurrentLeadCompany ? -1 : 1;
    }

    const dateDiff = latestAppointed(right).localeCompare(latestAppointed(left));
    if (dateDiff !== 0) return dateDiff;

    return left.companyName.localeCompare(right.companyName);
  });
}

function appointmentMatchesCompany(
  appointments: OfficerAppointmentsResponse,
  companyNumber?: string,
): boolean {
  if (!companyNumber?.trim()) return false;
  const target = companyNumber.trim().toUpperCase();
  return (appointments.items ?? []).some((item) => {
    const itemNum = (
      item.appointed_to?.company_number ??
      item.company_number ??
      ""
    )
      .trim()
      .toUpperCase();
    return itemNum === target;
  });
}

export async function getDecisionMakerPortfolio(
  input: {
    officerId?: string;
    name?: string;
    companyNumber?: string;
    isDemo?: boolean;
  },
  settings: LeadFinderSettings,
  now: Date = new Date(),
): Promise<DecisionMakerPortfolioResponse> {
  const officerId = input.officerId?.trim() || undefined;
  const name = input.name?.trim() || undefined;
  const companyNumber = input.companyNumber?.trim() || undefined;

  if (!officerId && !name) {
    return {
      ok: false,
      error: "Provide either an officerId or a decision maker name.",
      status: 400,
    };
  }

  const useDemo =
    Boolean(input.isDemo) ||
    !isCompaniesHouseConfigured() ||
    Boolean(officerId?.startsWith("demo-"));

  if (useDemo) {
    const displayName =
      name ||
      officerId
        ?.replace(/^demo-/, "")
        .replace(/-/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase()) ||
      "Decision maker";
    const companies = buildDemoPortfolioCompanies(
      displayName,
      companyNumber,
      settings,
      now,
    );
    const rate = getRateLimitStatus();
    return {
      ok: true,
      mode: "demo",
      resolution: "direct",
      person: {
        officerId: officerId ?? null,
        name: displayName,
        dateOfBirth: null,
        appointmentsUrl: null,
      },
      summary: computeSummary(companies.length, companies),
      companies,
      requestsUsed: 0,
      rateLimit: {
        limit: rate.limit,
        windowSeconds: rate.windowSeconds,
        used: rate.used,
        remaining: rate.remaining,
      },
      notice:
        "Demo mode — illustrative connected companies and charges shown because COMPANIES_HOUSE_API_KEY is not set or this is a demo sample lead.",
    };
  }

  if (officerId && !OFFICER_ID_PATTERN.test(officerId)) {
    return {
      ok: false,
      error: "Invalid Companies House officer ID format.",
      status: 400,
    };
  }

  const rateBefore = getRateLimitStatus();

  try {
    let resolvedOfficerId: string | null = officerId ?? null;
    let resolution: "direct" | "matched_by_company" = "direct";
    let appointments: OfficerAppointmentsResponse | null = null;

    if (resolvedOfficerId) {
      appointments = await getOfficerAppointments(
        `/officers/${encodeURIComponent(resolvedOfficerId)}/appointments`,
        50,
      );
      if (!appointments) {
        return {
          ok: false,
          error: "Officer appointment record not found on Companies House.",
          status: 404,
        };
      }
    } else if (name) {
      const searchResult = await searchOfficers(name, 10);
      const searchItems = searchResult.items ?? [];
      if (searchItems.length === 0) {
        const rateAfter = getRateLimitStatus();
        return {
          ok: true,
          mode: "live",
          resolution: "not_found",
          person: {
            officerId: null,
            name,
          },
          summary: computeSummary(0, []),
          companies: [],
          requestsUsed: Math.max(0, rateAfter.used - rateBefore.used),
          rateLimit: {
            limit: rateAfter.limit,
            windowSeconds: rateAfter.windowSeconds,
            used: rateAfter.used,
            remaining: rateAfter.remaining,
          },
          notice:
            "No matching officer profile was found in Companies House officer search. Shareholder-only PSCs or corporate PSCs do not have personal officer appointment pages.",
        };
      }

      const targetNorm = normalizePersonName(name);
      const rankedItems = [...searchItems].sort((left, right) => {
        const leftExact =
          normalizePersonName(left.title ?? "") === targetNorm ? 0 : 1;
        const rightExact =
          normalizePersonName(right.title ?? "") === targetNorm ? 0 : 1;
        return leftExact - rightExact;
      });

      const candidates: DecisionMakerSearchCandidate[] = [];
      for (const item of rankedItems) {
        const candidateId = extractOfficerIdFromPath(item.links?.self);
        if (!candidateId) continue;
        candidates.push({
          officerId: candidateId,
          name: item.title?.trim() || name,
          appointmentCount: item.appointment_count ?? null,
          dateOfBirth: item.date_of_birth ?? null,
          addressSnippet: addressSnippet(item.address),
          description: item.description?.trim() ?? null,
        });
      }

      // Disambiguate against the current company by checking up to the top 3 matches.
      if (companyNumber) {
        for (const candidate of candidates.slice(0, 3)) {
          const candidateAppts = await getOfficerAppointments(
            `/officers/${encodeURIComponent(candidate.officerId)}/appointments`,
            50,
          );
          if (
            candidateAppts &&
            appointmentMatchesCompany(candidateAppts, companyNumber)
          ) {
            resolvedOfficerId = candidate.officerId;
            appointments = candidateAppts;
            resolution = "matched_by_company";
            break;
          }
        }
      }

      if (!appointments) {
        const rateAfter = getRateLimitStatus();
        return {
          ok: true,
          mode: "live",
          resolution: "ambiguous",
          person: {
            officerId: null,
            name,
          },
          summary: computeSummary(0, []),
          companies: [],
          candidates: candidates.slice(0, 8),
          requestsUsed: Math.max(0, rateAfter.used - rateBefore.used),
          rateLimit: {
            limit: rateAfter.limit,
            windowSeconds: rateAfter.windowSeconds,
            used: rateAfter.used,
            remaining: rateAfter.remaining,
          },
          notice: companyNumber
            ? `Found ${candidates.length} officer match${candidates.length === 1 ? "" : "es"} for "${name}", none confirmed against company ${companyNumber} in the top results. Select the matching person below to inspect their companies and charges.`
            : "Select the matching officer below to inspect their connected companies and charges.",
        };
      }
    }

    const items = appointments?.items ?? [];
    const companies = groupAppointmentsByCompany(items, companyNumber);

    const rateNow = getRateLimitStatus();
    const autoCap = Math.min(
      AUTO_CHARGE_CHECK_CAP,
      Math.max(0, rateNow.remaining - RATE_BUFFER),
    );

    const activeIndices = companies
      .map((company, index) => ({ company, index }))
      .filter(
        ({ company }) =>
          !company.companyStatus ||
          company.companyStatus.toLowerCase() === "active",
      )
      .map(({ index }) => index);

    const indicesToCheck = activeIndices.length
      ? activeIndices.slice(0, autoCap)
      : companies.map((_, index) => index).slice(0, Math.min(5, autoCap));

    for (let offset = 0; offset < indicesToCheck.length; offset += CHARGE_BATCH_SIZE) {
      const batch = indicesToCheck.slice(offset, offset + CHARGE_BATCH_SIZE);
      await Promise.all(
        batch.map(async (companyIndex) => {
          const target = companies[companyIndex];
          try {
            const response = await getCompanyCharges(target.companyNumber, 25);
            const rawCharges = (response?.items ?? []).map(toRawChargeInput);
            const enriched = sortChargesForPortfolio(
              enrichCharges(rawCharges, settings, now),
            );
            const outstandingCount = enriched.filter((c) => c.isActive).length;
            const satisfiedCount = enriched.length - outstandingCount;
            const watchlistCount = enriched.filter(
              (c) => c.isActive && c.isWatchlistMatch,
            ).length;

            companies[companyIndex] = {
              ...target,
              chargesStatus: "loaded",
              totalChargesCount:
                response?.total_count ?? response?.total_results ?? enriched.length,
              outstandingChargesCount: outstandingCount,
              satisfiedChargesCount: satisfiedCount,
              watchlistMatchCount: watchlistCount,
              charges: enriched,
            };
          } catch (error) {
            companies[companyIndex] = {
              ...target,
              chargesStatus: "error",
              chargesError:
                error instanceof CompaniesHouseError
                  ? error.message
                  : "Could not load charges for this company.",
            };
          }
        }),
      );
    }

    const totalAppointments = appointments?.total_results ?? items.length;
    const summary = computeSummary(totalAppointments, companies);
    const rateAfter = getRateLimitStatus();

    const notices: string[] = [];
    if (totalAppointments > items.length) {
      notices.push(
        `Showing the first ${items.length} of ${totalAppointments} appointments on Companies House.`,
      );
    }
    if (summary.uncheckedCompaniesCount > 0) {
      notices.push(
        `${summary.uncheckedCompaniesCount} additional compan${summary.uncheckedCompaniesCount === 1 ? "y was" : "ies were"} not auto-checked (dissolved or beyond the ${AUTO_CHARGE_CHECK_CAP}-company auto-check cap). Use "Check charges" on any row to query it.`,
      );
    }

    const resolvedName =
      appointments?.name?.trim() ||
      items[0]?.name?.trim() ||
      name ||
      "Decision maker";

    return {
      ok: true,
      mode: "live",
      resolution,
      person: {
        officerId: resolvedOfficerId,
        name: resolvedName,
        dateOfBirth: appointments?.date_of_birth ?? null,
        appointmentsUrl: resolvedOfficerId
          ? `https://find-and-update.company-information.service.gov.uk/officers/${encodeURIComponent(resolvedOfficerId)}/appointments`
          : null,
      },
      summary,
      companies,
      requestsUsed: Math.max(0, rateAfter.used - rateBefore.used),
      rateLimit: {
        limit: rateAfter.limit,
        windowSeconds: rateAfter.windowSeconds,
        used: rateAfter.used,
        remaining: rateAfter.remaining,
      },
      notice: notices.length ? notices.join(" ") : undefined,
    };
  } catch (error) {
    if (error instanceof CompaniesHouseError) {
      return {
        ok: false,
        error: error.message,
        status: error.status,
      };
    }
    return {
      ok: false,
      error: "Could not complete the Companies House decision-maker lookup.",
      status: 502,
    };
  }
}

export async function getCompanyChargesForLead(
  companyNumber: string,
  isDemo: boolean,
  settings: LeadFinderSettings,
  now: Date = new Date(),
): Promise<CompanyChargesLookupResponse> {
  const cleanedNumber = companyNumber.trim();
  const useDemo = isDemo || !isCompaniesHouseConfigured() || cleanedNumber.startsWith("DEMO");

  if (useDemo) {
    const record = buildDemoRecords(now).find(
      (item) =>
        item.search.companyNumber.toUpperCase() === cleanedNumber.toUpperCase(),
    );
    const charges = sortChargesForPortfolio(
      enrichCharges(record?.charges ?? [], settings, now),
    );
    const outstandingCount = charges.filter((c) => c.isActive).length;
    const rate = getRateLimitStatus();
    return {
      ok: true,
      mode: "demo",
      companyNumber: cleanedNumber,
      totalChargesCount: charges.length,
      outstandingChargesCount: outstandingCount,
      satisfiedChargesCount: charges.length - outstandingCount,
      watchlistMatchCount: charges.filter(
        (c) => c.isActive && c.isWatchlistMatch,
      ).length,
      charges,
      requestsUsed: 0,
      rateLimit: {
        limit: rate.limit,
        windowSeconds: rate.windowSeconds,
        used: rate.used,
        remaining: rate.remaining,
      },
    };
  }

  const rateBefore = getRateLimitStatus();
  try {
    const response = await getCompanyCharges(cleanedNumber, 25);
    const rawCharges = (response?.items ?? []).map(toRawChargeInput);
    const charges = sortChargesForPortfolio(
      enrichCharges(rawCharges, settings, now),
    );
    const outstandingCount = charges.filter((c) => c.isActive).length;
    const rateAfter = getRateLimitStatus();

    return {
      ok: true,
      mode: "live",
      companyNumber: cleanedNumber,
      totalChargesCount:
        response?.total_count ?? response?.total_results ?? charges.length,
      outstandingChargesCount: outstandingCount,
      satisfiedChargesCount: charges.length - outstandingCount,
      watchlistMatchCount: charges.filter(
        (c) => c.isActive && c.isWatchlistMatch,
      ).length,
      charges,
      requestsUsed: Math.max(0, rateAfter.used - rateBefore.used),
      rateLimit: {
        limit: rateAfter.limit,
        windowSeconds: rateAfter.windowSeconds,
        used: rateAfter.used,
        remaining: rateAfter.remaining,
      },
    };
  } catch (error) {
    if (error instanceof CompaniesHouseError) {
      return {
        ok: false,
        error: error.message,
        status: error.status,
      };
    }
    return {
      ok: false,
      error: "Could not load charges for this company.",
      status: 502,
    };
  }
}
