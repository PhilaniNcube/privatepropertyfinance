import {
  advancedSearchCompanies,
  CompaniesHouseError,
  getCompanyCharges,
  getCompanyOfficers,
  getCompanyPSCs,
  getCompanyProfile,
  getOfficerAppointments,
  getRateLimitStatus,
  isCompaniesHouseConfigured,
} from "@/lib/companies-house/client";
import type {
  AdvancedSearchCompanyItem,
  AdvancedSearchParams,
  ChargesResponse,
  CompaniesHouseAddress,
  OfficerItem,
  PscItem,
} from "@/lib/companies-house/types";
import {
  buildDemoRecords,
  qualifyDemoRecord,
  type DemoRecord,
} from "./demo-data";
import { buildPaginationMeta } from "./directors-search";
import {
  FINANCE_LINE_LABELS,
  isNonUkLocation,
  joinAddressParts,
  normaliseOfficeKey,
  todayIso,
} from "./format";
import { queryMortgageIndexCompanies } from "./mortgage-index-query";
import {
  COMPANY_TYPE_OPTIONS,
  getPlaybook,
  isPlaybookId,
  parseChargesFilter,
  parseLimit,
  parsePage,
  parseSicCodes,
  PLAYBOOKS,
  type LeadDiscoveryFilters,
} from "./playbooks";
import { getMortgageIndexStatus } from "./psc-index-db";
import {
  buildExitWindowSummary,
  buildOutreachBrief,
  enrichCharges,
  scoreLead,
  selectPrimaryCharge,
  selectRefinanceCharge,
  toRawChargeInput,
} from "./scoring";
import type {
  ChargesFilter,
  DiscoveryError,
  DiscoveryQuerySummary,
  DiscoveryResult,
  DiscoveryResponse,
  FinanceLine,
  LeadCandidate,
  LeadFinderSettings,
  OfficerSummary,
  PaginationMeta,
  PlaybookId,
  PscSummary,
  QualifiedCompany,
} from "./types";

const ADVANCED_SEARCH_MAX_RESULTS = 5000;
const CHARGE_PRECHECK_RATE_BUFFER = 15;

const FINANCE_LINES: FinanceLine[] = [
  "commercial-mortgages",
  "bridging-loans",
  "development-finance",
  "foreign-national-buy-to-let-mortgages",
];

type PlannedSearch = {
  label: string;
  description: string;
  params: AdvancedSearchParams;
  quota: number;
};

function resolveFinanceLine(
  playbookId: PlaybookId,
  financeLine?: FinanceLine,
): FinanceLine {
  const playbook = getPlaybook(playbookId);
  if (playbook) return playbook.financeLine;
  if (financeLine && FINANCE_LINES.includes(financeLine)) return financeLine;
  return "commercial-mortgages";
}

function resolvePlaybookId(value: string | undefined): PlaybookId {
  if (isPlaybookId(value)) return value;
  if (value === "custom") return "custom";
  return "development-finance";
}

function safeLimit(limit?: number): number {
  if (limit == null) return 5;
  if (!Number.isFinite(limit)) return 5;
  return Math.min(8, Math.max(3, Math.round(limit)));
}

function safePage(page?: number): number {
  if (page == null || !Number.isFinite(page) || page < 1) return 1;
  return Math.floor(page);
}

function addressToString(
  address?: CompaniesHouseAddress | null,
): string | null {
  if (!address) return null;
  const joined = joinAddressParts([
    address.premises,
    address.address_line_1,
    address.address_line_2,
    address.locality,
    address.region,
    address.postal_code,
    address.country,
  ]);
  return joined || null;
}

function describeParams(params: AdvancedSearchParams): string {
  const pieces: string[] = [];
  const companyName = params.company_name_includes ?? params.company_name;
  if (companyName) pieces.push(`Name contains “${companyName}”`);
  if (params.company_type) {
    const type = COMPANY_TYPE_OPTIONS.find(
      (option) => option.value === params.company_type,
    );
    pieces.push(type?.label ?? params.company_type);
  }
  if (params.sic_codes) pieces.push(`SIC ${params.sic_codes.replace(/,/g, ", ")}`);
  if (params.location) pieces.push(`Location “${params.location}”`);
  if (params.incorporated_from) {
    pieces.push(`Incorporated from ${params.incorporated_from}`);
  }
  if (params.incorporated_to) {
    pieces.push(`Incorporated to ${params.incorporated_to}`);
  }
  pieces.push(
    params.company_type === "registered-overseas-entity"
      ? "Registered entities"
      : "Active companies",
  );
  return pieces.join(" · ");
}

function buildSearchPlan(
  playbookId: PlaybookId,
  filters: LeadDiscoveryFilters,
  limit: number,
  page: number,
): PlannedSearch[] {
  const query = filters.query?.trim() ?? "";
  const location = filters.location?.trim() ?? "";
  const companyType = filters.companyType?.trim() ?? "";
  const sicCodes = parseSicCodes(filters.sicCodes);
  const incorporatedFrom = filters.incorporatedFrom?.trim() || undefined;
  const incorporatedTo = filters.incorporatedTo?.trim() || undefined;

  if (
    playbookId === "foreign-national-btl" &&
    !companyType
  ) {
    const overseasQuota = Math.max(1, Math.ceil(limit / 2));
    const ukQuota = Math.max(1, limit - overseasQuota);
    const overseasStart = (page - 1) * overseasQuota;
    const ukStart = (page - 1) * ukQuota;
    const overseasParams: AdvancedSearchParams = {
      company_type: "registered-overseas-entity",
      company_status: "active",
      company_name: query || undefined,
      location: location || undefined,
      start_index: overseasStart,
      size: Math.max(2, overseasQuota),
    };
    const ukParams: AdvancedSearchParams = {
      company_type: "ltd",
      company_status: "active",
      sic_codes: (sicCodes.length ? sicCodes : ["68100", "68209"]).join(","),
      company_name: query || undefined,
      location: location || undefined,
      incorporated_from: incorporatedFrom,
      incorporated_to: incorporatedTo,
      start_index: ukStart,
      size: Math.max(2, ukQuota),
    };
    return [
      {
        label: "Registered overseas entities",
        description: describeParams(overseasParams),
        params: overseasParams,
        quota: overseasQuota,
      },
      {
        label: "Recent UK property SPVs",
        description: describeParams(ukParams),
        params: ukParams,
        quota: ukQuota,
      },
    ];
  }

  const params: AdvancedSearchParams = {
    company_name: query || undefined,
    company_type: companyType || undefined,
    company_status: "active",
    sic_codes: sicCodes.length ? sicCodes.join(",") : undefined,
    location: location || undefined,
    incorporated_from: incorporatedFrom,
    incorporated_to: incorporatedTo,
    start_index: (page - 1) * limit,
    size: limit,
  };

  const playbook = getPlaybook(playbookId);
  return [
    {
      label: playbook ? `${playbook.name} search` : "Custom advanced search",
      description: describeParams(params),
      params,
      quota: limit,
    },
  ];
}

function hasAnySearchCriteria(filters: LeadDiscoveryFilters): boolean {
  return Boolean(
    filters.query?.trim() ||
      parseSicCodes(filters.sicCodes).length ||
      filters.companyType?.trim() ||
      filters.location?.trim() ||
      filters.incorporatedFrom?.trim() ||
      filters.incorporatedTo?.trim(),
  );
}

function officerName(officer: OfficerItem): string {
  return officer.name?.trim() || "Unknown officer";
}

function mapPsc(psc: PscItem): PscSummary {
  const location =
    psc.country_of_residence ||
    psc.nationality ||
    psc.address?.country ||
    psc.identification?.country_registered ||
    null;
  return {
    name: psc.name?.trim() || "Unknown PSC",
    kind: psc.kind ?? null,
    countryOfResidence: psc.country_of_residence ?? null,
    nationality: psc.nationality ?? null,
    isNonUk: isNonUkLocation(location) === true,
    naturesOfControl: psc.natures_of_control ?? [],
    notifiedOn: psc.notified_on ?? null,
    ceasedOn: psc.ceased_on ?? null,
  };
}

async function qualifyLiveCompany(
  item: AdvancedSearchCompanyItem,
  settings: LeadFinderSettings,
  now: Date,
  prefetchedCharges?: ChargesResponse | null,
): Promise<QualifiedCompany | null> {
  const companyNumber = item.company_number?.trim();
  if (!companyNumber) return null;

  const settle = async <T,>(promise: Promise<T | null>): Promise<T | null> => {
    try {
      return await promise;
    } catch {
      return null;
    }
  };

  const [profile, officersResponse, pscsResponse, chargesResponse] =
    await Promise.all([
      settle(getCompanyProfile(companyNumber)),
      settle(getCompanyOfficers(companyNumber)),
      settle(getCompanyPSCs(companyNumber)),
      prefetchedCharges !== undefined
        ? Promise.resolve(prefetchedCharges)
        : settle(getCompanyCharges(companyNumber)),
    ]);

  const officerItems = officersResponse?.items ?? [];
  const officers: OfficerSummary[] = officerItems.map((officer) => {
    const location = officer.country_of_residence || officer.nationality || null;
    return {
      id:
        officer.links?.officer?.appointments?.split("/").filter(Boolean).slice(-2, -1)[0] ??
        undefined,
      name: officerName(officer),
      role: officer.officer_role ?? "officer",
      appointedOn: officer.appointed_on ?? null,
      nationality: officer.nationality ?? null,
      countryOfResidence: officer.country_of_residence ?? null,
      occupation: officer.occupation ?? null,
      isNonUk: isNonUkLocation(location) === true,
      appointmentCount: null,
      appointmentCountSource: "companies-house",
      active: !officer.resigned_on,
    };
  });

  // Enrich up to two active officers with appointment history — keeps the
  // request budget controlled while still spotting serial developers.
  const toEnrich = officers
    .map((officer, index) => ({ officer, index, source: officerItems[index] }))
    .filter(
      ({ officer, source }) =>
        officer.active && Boolean(source?.links?.officer?.appointments),
    )
    .slice(0, 2);

  const appointmentResults = await Promise.all(
    toEnrich.map(async ({ source }) => {
      const path = source?.links?.officer?.appointments;
      if (!path) return null;
      try {
        const response = await getOfficerAppointments(path, 25);
        if (!response) return null;
        return (
          response.total_results ??
          (response.items ? response.items.length : null)
        );
      } catch {
        return null;
      }
    }),
  );

  toEnrich.forEach(({ index }, resultIndex) => {
    officers[index].appointmentCount = appointmentResults[resultIndex];
  });

  const pscs: PscSummary[] = (pscsResponse?.items ?? []).map(mapPsc);

  const rawCharges = (chargesResponse?.items ?? []).map(toRawChargeInput);
  const charges = enrichCharges(rawCharges, settings, now);
  const watchlistCharge = selectPrimaryCharge(charges);
  const estimatedExitWindow = buildExitWindowSummary(
    watchlistCharge ?? selectRefinanceCharge(charges),
  );
  const activeChargeCount = charges.filter((charge) => charge.isActive).length;

  const maxAppointments = officers.reduce(
    (highest, officer) => Math.max(highest, officer.appointmentCount ?? 0),
    0,
  );
  const nonUkCountries = Array.from(
    new Set([
      ...officers
        .filter((officer) => officer.isNonUk)
        .map((officer) => officer.countryOfResidence || officer.nationality)
        .filter((value): value is string => Boolean(value)),
      ...pscs
        .filter((psc) => psc.isNonUk)
        .map((psc) => psc.countryOfResidence || psc.nationality)
        .filter((value): value is string => Boolean(value)),
    ]),
  );

  const registeredOffice =
    addressToString(profile?.registered_office_address) ??
    addressToString(item.registered_office_address) ??
    null;
  const sicCodes = profile?.sic_codes ?? item.sic_codes ?? [];

  return {
    companyNumber,
    companyName:
      profile?.company_name?.trim() ||
      item.company_name?.trim() ||
      `Company ${companyNumber}`,
    companyStatus: profile?.company_status ?? item.company_status ?? "active",
    companyType: profile?.type ?? item.company_type ?? null,
    incorporatedAt: profile?.date_of_creation ?? item.date_of_creation ?? null,
    registeredOffice,
    registeredOfficeKey: normaliseOfficeKey(registeredOffice),
    sicCodes,
    accountsCategory: profile?.accounts?.category ?? null,
    officers,
    pscs,
    charges,
    nonUkResidency: nonUkCountries.length > 0,
    nonUkCountries,
    serialDeveloper: maxAppointments >= 3,
    maxAppointments,
    activeChargeCount,
    watchlistCharge,
    estimatedExitWindow,
    source: "companies-house",
    isDemo: false,
  };
}

function matchesDemoFilters(record: DemoRecord, filters: LeadDiscoveryFilters): boolean {
  const query = filters.query?.trim().toLowerCase();
  if (query && !record.search.companyName.toLowerCase().includes(query)) {
    return false;
  }

  const sicCodes = parseSicCodes(filters.sicCodes);
  if (
    sicCodes.length &&
    !sicCodes.some((code) => record.search.sicCodes.includes(code))
  ) {
    return false;
  }

  const companyType = filters.companyType?.trim();
  if (companyType && record.search.companyType !== companyType) {
    return false;
  }

  const location = filters.location?.trim().toLowerCase();
  if (location && !record.search.registeredOffice.toLowerCase().includes(location)) {
    return false;
  }

  const from = filters.incorporatedFrom?.trim();
  if (from && record.search.incorporatedAt < from) return false;
  const to = filters.incorporatedTo?.trim();
  if (to && record.search.incorporatedAt > to) return false;

  return true;
}

function selectDemoRecords(
  playbookId: PlaybookId,
  filters: LeadDiscoveryFilters,
  limit: number,
  page: number,
): {
  records: DemoRecord[];
  queries: DiscoveryQuerySummary[];
  totalResults: number;
  pagination: PaginationMeta;
} {
  const records = buildDemoRecords();
  const query = filters.query?.trim() ?? "";
  const location = filters.location?.trim() ?? "";
  const companyType = filters.companyType?.trim() ?? "";
  const sicCodes = parseSicCodes(filters.sicCodes);

  if (playbookId === "foreign-national-btl" && !companyType) {
    const overseasQuota = Math.max(1, Math.ceil(limit / 2));
    const ukQuota = Math.max(1, limit - overseasQuota);
    const overseasAll = records.filter(
      (record) =>
        record.search.playbooks.includes("foreign-national-btl") &&
        record.search.companyType === "registered-overseas-entity" &&
        matchesDemoFilters(record, {
          playbook: playbookId,
          query,
          location,
          companyType: "",
          sicCodes: "",
          incorporatedFrom: "",
          incorporatedTo: "",
        }),
    );
    const ukAll = records.filter(
      (record) =>
        record.search.playbooks.includes("foreign-national-btl") &&
        record.search.companyType !== "registered-overseas-entity" &&
        matchesDemoFilters(record, {
          ...filters,
          playbook: playbookId,
          sicCodes: sicCodes.length ? filters.sicCodes : "68100,68209",
          companyType: "ltd",
        }),
    );
    const overseasPages =
      overseasAll.length > 0 ? Math.ceil(overseasAll.length / overseasQuota) : 0;
    const ukPages = ukAll.length > 0 ? Math.ceil(ukAll.length / ukQuota) : 0;
    const totalPages = Math.max(1, overseasPages, ukPages);
    const clampedPage = Math.min(page, totalPages);
    const totalResults = overseasAll.length + ukAll.length;
    const combined = [
      ...overseasAll.slice(
        (clampedPage - 1) * overseasQuota,
        clampedPage * overseasQuota,
      ),
      ...ukAll.slice((clampedPage - 1) * ukQuota, clampedPage * ukQuota),
    ];
    return {
      records: combined,
      totalResults,
      pagination: {
        page: clampedPage,
        pageSize: limit,
        totalResults,
        reachableResults: totalResults,
        totalPages,
        startIndex: (clampedPage - 1) * limit,
        hasPreviousPage: clampedPage > 1,
        hasNextPage: totalResults > 0 && clampedPage < totalPages,
        isCapped: false,
      },
      queries: [
        {
          label: "Registered overseas entities",
          description: describeParams({
            company_type: "registered-overseas-entity",
            company_status: "active",
            company_name: query || undefined,
            location: location || undefined,
          }),
          totalResults: overseasAll.length,
        },
        {
          label: "Recent UK property SPVs",
          description: describeParams({
            company_type: "ltd",
            company_status: "active",
            sic_codes: (sicCodes.length ? sicCodes : ["68100", "68209"]).join(","),
            incorporated_from: filters.incorporatedFrom || undefined,
            incorporated_to: filters.incorporatedTo || undefined,
          }),
          totalResults: ukAll.length,
        },
      ],
    };
  }

  const matched = records.filter((record) => {
    if (
      playbookId !== "custom" &&
      !record.search.playbooks.includes(playbookId)
    ) {
      return false;
    }
    return matchesDemoFilters(record, filters);
  });

  const pagination = buildPaginationMeta({
    requestedPage: page,
    pageSize: limit,
    totalResults: matched.length,
  });
  const playbook = getPlaybook(playbookId);
  return {
    records: matched.slice(pagination.startIndex, pagination.startIndex + limit),
    totalResults: matched.length,
    pagination,
    queries: [
      {
        label: playbook ? `${playbook.name} search` : "Custom advanced search",
        description: describeParams({
          company_name: query || undefined,
          company_type: companyType || undefined,
          company_status: "active",
          sic_codes: sicCodes.length ? sicCodes.join(",") : undefined,
          location: location || undefined,
          incorporated_from: filters.incorporatedFrom || undefined,
          incorporated_to: filters.incorporatedTo || undefined,
        }),
        totalResults: matched.length,
      },
    ],
  };
}

function finaliseCandidates(
  qualified: QualifiedCompany[],
  financeLine: FinanceLine,
  playbookId: PlaybookId,
  settings: LeadFinderSettings,
  now: Date,
): LeadCandidate[] {
  const officeCounts = new Map<string, number>();
  qualified.forEach((company) => {
    if (!company.registeredOfficeKey) return;
    officeCounts.set(
      company.registeredOfficeKey,
      (officeCounts.get(company.registeredOfficeKey) ?? 0) + 1,
    );
  });

  return qualified
    .map((company) => {
      const sharedOfficeCount = company.registeredOfficeKey
        ? officeCounts.get(company.registeredOfficeKey) ?? 1
        : 1;
      const withShared = { ...company, sharedOfficeCount };
      const scoring = scoreLead(withShared, financeLine, settings, now);
      const candidate: LeadCandidate = {
        ...withShared,
        financeLine,
        playbook: playbookId,
        score: scoring.score,
        priority: scoring.priority,
        breakdown: scoring.breakdown,
        signals: scoring.signals,
        outreachBrief: "",
      };
      return {
        ...candidate,
        outreachBrief: buildOutreachBrief(candidate, settings, now),
      };
    })
    .sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score;
      return left.companyName.localeCompare(right.companyName);
    });
}

function dedupeItems(
  items: AdvancedSearchCompanyItem[],
): AdvancedSearchCompanyItem[] {
  const seen = new Set<string>();
  const unique: AdvancedSearchCompanyItem[] = [];
  items.forEach((item) => {
    const number = item.company_number?.trim();
    if (!number || seen.has(number)) return;
    seen.add(number);
    unique.push(item);
  });
  return unique;
}

type ExecutedSearchResult = {
  plan: PlannedSearch;
  items: AdvancedSearchCompanyItem[];
  total: number;
};

async function executeSearchPlan(
  plan: PlannedSearch[],
): Promise<ExecutedSearchResult[]> {
  const results: ExecutedSearchResult[] = [];
  for (const planned of plan) {
    const startIndex = planned.params.start_index ?? 0;
    const requestedSize = planned.params.size ?? planned.quota;

    if (startIndex >= ADVANCED_SEARCH_MAX_RESULTS) {
      const countRes = await advancedSearchCompanies({
        ...planned.params,
        start_index: 0,
        size: 1,
      });
      const countItems = dedupeItems(countRes.items ?? []);
      results.push({
        plan: planned,
        items: [],
        total: countRes.hits ?? countRes.total_results ?? countItems.length,
      });
      continue;
    }

    const boundedSize = Math.min(
      requestedSize,
      ADVANCED_SEARCH_MAX_RESULTS - startIndex,
    );

    try {
      const response = await advancedSearchCompanies({
        ...planned.params,
        start_index: startIndex,
        size: boundedSize,
      });
      const items = dedupeItems(response.items ?? []);
      results.push({
        plan: planned,
        items,
        total: response.hits ?? response.total_results ?? items.length,
      });
    } catch (error) {
      if (
        error instanceof CompaniesHouseError &&
        error.status === 416 &&
        startIndex > 0
      ) {
        const fallback = await advancedSearchCompanies({
          ...planned.params,
          start_index: 0,
          size: 1,
        });
        const fallbackItems = dedupeItems(fallback.items ?? []);
        results.push({
          plan: planned,
          items: [],
          total: fallback.hits ?? fallback.total_results ?? fallbackItems.length,
        });
      } else {
        throw error;
      }
    }
  }
  return results;
}

export async function discoverLeads(
  rawFilters: LeadDiscoveryFilters,
  options: {
    settings: LeadFinderSettings;
    now?: Date;
  },
): Promise<DiscoveryResponse> {
  const now = options.now ?? new Date();
  const settings = options.settings;
  const playbookId = resolvePlaybookId(rawFilters.playbook);
  const financeLine = resolveFinanceLine(playbookId, rawFilters.financeLine);
  const limit = safeLimit(rawFilters.limit);
  const requestedPage = safePage(rawFilters.page);
  const chargesFilter: ChargesFilter = parseChargesFilter(
    rawFilters.chargesFilter,
  );
  const filters: LeadDiscoveryFilters = {
    ...rawFilters,
    playbook: playbookId,
    chargesFilter,
    limit,
    page: requestedPage,
  };
  const mode: "live" | "demo" = isCompaniesHouseConfigured() ? "live" : "demo";
  const playbook = getPlaybook(playbookId);
  const playbookName = playbook?.name ?? "Custom search";

  if (playbookId === "custom" && !hasAnySearchCriteria(filters)) {
    return {
      ok: false,
      mode,
      error:
        "Add at least one search criterion — company name, SIC code, location, company type or incorporation date.",
    };
  }

  if (mode === "demo") {
    const matchesChargeFilter = (company: QualifiedCompany): boolean => {
      if (chargesFilter === "outstanding") return company.activeChargeCount > 0;
      if (chargesFilter === "completing-12m") {
        return company.charges.some((c) => c.isCompletingWithin12Months);
      }
      return true;
    };

    const selection =
      chargesFilter === "all"
        ? selectDemoRecords(playbookId, filters, limit, requestedPage)
        : (() => {
            const allRecords = selectDemoRecords(playbookId, filters, 100, 1);
            const filteredRecords = allRecords.records.filter((record) =>
              matchesChargeFilter(qualifyDemoRecord(record, settings, now)),
            );
            const pagination = buildPaginationMeta({
              requestedPage,
              pageSize: limit,
              totalResults: filteredRecords.length,
            });
            return {
              records: filteredRecords.slice(
                pagination.startIndex,
                pagination.startIndex + limit,
              ),
              totalResults: filteredRecords.length,
              pagination,
              queries: allRecords.queries.map((q) => ({
                ...q,
                totalResults: filteredRecords.length,
              })),
            };
          })();

    const qualified = selection.records.map((record) =>
      qualifyDemoRecord(record, settings, now),
    );
    const candidates = finaliseCandidates(
      qualified,
      financeLine,
      playbookId,
      settings,
      now,
    );
    const rate = getRateLimitStatus();
    return {
      ok: true,
      mode: "demo",
      financeLine,
      playbook: playbookId,
      playbookName,
      candidates,
      totalResults: selection.totalResults,
      pagination: selection.pagination,
      queries: selection.queries,
      requestsUsed: 0,
      rateLimit: {
        limit: rate.limit,
        windowSeconds: rate.windowSeconds,
        used: rate.used,
        remaining: rate.remaining,
      },
      fetchedAt: now.toISOString(),
      notice:
        "Demo mode — sample companies are returned because COMPANIES_HOUSE_API_KEY is not set. Officer, PSC and charge details are illustrative examples, not live filings.",
    };
  }

  const rateBefore = getRateLimitStatus();

  try {
    if (chargesFilter !== "all") {
      const mortgageStatus = await getMortgageIndexStatus();
      const batchSize =
        chargesFilter === "completing-12m" ? Math.min(18, limit * 3) : limit;
      const startIndex = (requestedPage - 1) * limit;

      let candidateItems: AdvancedSearchCompanyItem[] = [];
      let totalResults = 0;
      let pagination: PaginationMeta;
      let queries: DiscoveryQuerySummary[];
      let notice: string | undefined;

      if (mortgageStatus.hasRows) {
        const mortRes = await queryMortgageIndexCompanies({
          query: filters.query,
          sicCodes: filters.sicCodes,
          companyType: filters.companyType,
          location: filters.location,
          incorporatedFrom: filters.incorporatedFrom,
          incorporatedTo: filters.incorporatedTo,
          startIndex,
          limit: batchSize,
        });
        totalResults = mortRes.total;
        pagination = buildPaginationMeta({
          requestedPage,
          pageSize: limit,
          totalResults,
          maxReachable: 10_000,
        });
        if (requestedPage > pagination.totalPages && totalResults > 0) {
          const retry = await queryMortgageIndexCompanies({
            query: filters.query,
            sicCodes: filters.sicCodes,
            companyType: filters.companyType,
            location: filters.location,
            incorporatedFrom: filters.incorporatedFrom,
            incorporatedTo: filters.incorporatedTo,
            startIndex: pagination.startIndex,
            limit: batchSize,
          });
          candidateItems = retry.items;
        } else {
          candidateItems = mortRes.items;
        }
        queries = [
          {
            label:
              chargesFilter === "completing-12m"
                ? "Turso Mortgage Index (outstanding → ≤12m filter)"
                : "Turso Mortgage Index (outstanding charges)",
            description: `Active companies with outstanding charges${filters.sicCodes ? ` · SIC ${filters.sicCodes}` : ""}${filters.location ? ` · Location “${filters.location}”` : ""}`,
            totalResults,
          },
        ];
      } else {
        const fallbackBatchSize = Math.min(18, limit * 3);
        let plan = buildSearchPlan(
          playbookId,
          filters,
          fallbackBatchSize,
          1,
        ).map((planned) => ({
          ...planned,
          params: {
            ...planned.params,
            start_index: startIndex,
            size: Math.max(2, Math.ceil(fallbackBatchSize / (playbookId === "foreign-national-btl" && !filters.companyType ? 2 : 1))),
          },
        }));
        let searchResults = await executeSearchPlan(plan);
        totalResults = searchResults.reduce((sum, r) => sum + r.total, 0);
        const streamPages = searchResults.map((result) => {
          const reachable = Math.min(result.total, ADVANCED_SEARCH_MAX_RESULTS);
          return reachable > 0 ? Math.ceil(reachable / limit) : 0;
        });
        const totalPages = Math.max(1, ...streamPages);
        const effectivePage = Math.min(requestedPage, totalPages);
        if (requestedPage > totalPages && totalResults > 0) {
          const retryStart = (effectivePage - 1) * limit;
          plan = plan.map((planned) => ({
            ...planned,
            params: { ...planned.params, start_index: retryStart },
          }));
          searchResults = await executeSearchPlan(plan);
          totalResults = searchResults.reduce((sum, r) => sum + r.total, 0);
        }
        pagination = buildPaginationMeta({
          requestedPage: effectivePage,
          pageSize: limit,
          totalResults,
          maxReachable: ADVANCED_SEARCH_MAX_RESULTS,
        });
        candidateItems = dedupeItems(searchResults.flatMap((r) => r.items));
        queries = searchResults.map(({ plan: planned, total }) => ({
          label: planned.label,
          description: planned.description,
          totalResults: total,
        }));
        notice =
          "Tip: run `pnpm sync:psc -- --mortgages-only` to populate the Turso mortgage index for instant outstanding-charges pre-filtering (0 wasted API calls).";
      }

      const selectedWithCharges: Array<{
        item: AdvancedSearchCompanyItem;
        prefetchedCharges?: ChargesResponse | null;
      }> = [];

      if (mortgageStatus.hasRows && chargesFilter === "outstanding") {
        for (const item of candidateItems.slice(0, limit)) {
          selectedWithCharges.push({ item });
        }
      } else {
        for (const item of candidateItems) {
          if (selectedWithCharges.length >= limit) break;
          if (getRateLimitStatus().remaining <= CHARGE_PRECHECK_RATE_BUFFER) {
            notice = `${notice ? `${notice} ` : ""}Stopped charge pre-checking early to protect your 5-minute API rate budget.`;
            break;
          }
          const companyNumber = item.company_number?.trim();
          if (!companyNumber) continue;
          let chargesRes: ChargesResponse | null = null;
          try {
            chargesRes = await getCompanyCharges(companyNumber);
          } catch {
            continue;
          }
          const enriched = enrichCharges(
            (chargesRes?.items ?? []).map(toRawChargeInput),
            settings,
            now,
          );
          const matches =
            chargesFilter === "outstanding"
              ? enriched.some((charge) => charge.isActive)
              : enriched.some(
                  (charge) =>
                    charge.isActive && charge.isCompletingWithin12Months,
                );
          if (matches) {
            selectedWithCharges.push({ item, prefetchedCharges: chargesRes });
          }
        }
      }

      const qualified: QualifiedCompany[] = [];
      for (const entry of selectedWithCharges) {
        const company = await qualifyLiveCompany(
          entry.item,
          settings,
          now,
          entry.prefetchedCharges,
        );
        if (company) qualified.push(company);
      }

      const candidates = finaliseCandidates(
        qualified,
        financeLine,
        playbookId,
        settings,
        now,
      );
      const rateAfter = getRateLimitStatus();
      return {
        ok: true,
        mode: "live",
        financeLine,
        playbook: playbookId,
        playbookName,
        candidates,
        totalResults,
        pagination,
        queries,
        requestsUsed: Math.max(0, rateAfter.used - rateBefore.used),
        rateLimit: {
          limit: rateAfter.limit,
          windowSeconds: rateAfter.windowSeconds,
          used: rateAfter.used,
          remaining: rateAfter.remaining,
        },
        fetchedAt: now.toISOString(),
        ...(notice ? { notice } : {}),
      };
    }

    let plan = buildSearchPlan(playbookId, filters, limit, requestedPage);
    let searchResults = await executeSearchPlan(plan);

    const streamPages = searchResults.map((result) => {
      const reachable = Math.min(result.total, ADVANCED_SEARCH_MAX_RESULTS);
      return reachable > 0 ? Math.ceil(reachable / result.plan.quota) : 0;
    });
    const totalPages = Math.max(1, ...streamPages);
    let totalResults = searchResults.reduce((sum, result) => sum + result.total, 0);

    let effectivePage = Math.min(requestedPage, totalPages);
    if (requestedPage > totalPages && totalResults > 0) {
      effectivePage = totalPages;
      plan = buildSearchPlan(playbookId, filters, limit, effectivePage);
      searchResults = await executeSearchPlan(plan);
      totalResults = searchResults.reduce((sum, result) => sum + result.total, 0);
    }

    const pagination: PaginationMeta =
      plan.length === 1
        ? buildPaginationMeta({
            requestedPage: effectivePage,
            pageSize: limit,
            totalResults: searchResults[0]?.total ?? 0,
            maxReachable: ADVANCED_SEARCH_MAX_RESULTS,
          })
        : (() => {
            const reachableResults = searchResults.reduce(
              (sum, result) =>
                sum + Math.min(result.total, ADVANCED_SEARCH_MAX_RESULTS),
              0,
            );
            const isCapped = searchResults.some(
              (result) => result.total > ADVANCED_SEARCH_MAX_RESULTS,
            );
            return {
              page: effectivePage,
              pageSize: limit,
              totalResults,
              reachableResults,
              totalPages,
              startIndex: (effectivePage - 1) * limit,
              hasPreviousPage: effectivePage > 1,
              hasNextPage: reachableResults > 0 && effectivePage < totalPages,
              isCapped,
            };
          })();

    const combined: AdvancedSearchCompanyItem[] = [];
    const seenNumbers = new Set<string>();
    searchResults.forEach(({ plan: planned, items }) => {
      let taken = 0;
      for (const item of items) {
        if (taken >= planned.quota) break;
        const number = item.company_number?.trim();
        if (!number || seenNumbers.has(number)) continue;
        seenNumbers.add(number);
        combined.push(item);
        taken += 1;
      }
    });

    const selected = combined.slice(0, limit);
    const qualified: QualifiedCompany[] = [];
    for (const item of selected) {
      const company = await qualifyLiveCompany(item, settings, now);
      if (company) qualified.push(company);
    }

    const candidates = finaliseCandidates(
      qualified,
      financeLine,
      playbookId,
      settings,
      now,
    );
    const rateAfter = getRateLimitStatus();
    const queries: DiscoveryQuerySummary[] = searchResults.map(
      ({ plan: planned, total }) => ({
        label: planned.label,
        description: planned.description,
        totalResults: total,
      }),
    );

    const notice = pagination.isCapped
      ? plan.length > 1
        ? `Companies House returned ${totalResults.toLocaleString("en-GB")} total matches; each search stream is capped at the first ${ADVANCED_SEARCH_MAX_RESULTS.toLocaleString("en-GB")} results. Narrow your filters to inspect deeper matches.`
        : `Companies House returned ${totalResults.toLocaleString("en-GB")} matches; pagination is capped at the first ${ADVANCED_SEARCH_MAX_RESULTS.toLocaleString("en-GB")} results. Narrow your filters to inspect deeper matches.`
      : undefined;

    return {
      ok: true,
      mode: "live",
      financeLine,
      playbook: playbookId,
      playbookName,
      candidates,
      totalResults,
      pagination,
      queries,
      requestsUsed: Math.max(0, rateAfter.used - rateBefore.used),
      rateLimit: {
        limit: rateAfter.limit,
        windowSeconds: rateAfter.windowSeconds,
        used: rateAfter.used,
        remaining: rateAfter.remaining,
      },
      fetchedAt: now.toISOString(),
      ...(notice ? { notice } : {}),
    };
  } catch (error) {
    const message =
      error instanceof CompaniesHouseError
        ? error.message
        : "Could not complete the Companies House search.";
    const detail =
      error instanceof CompaniesHouseError
        ? `Status ${error.status} · ${error.path}`
        : error instanceof Error
          ? error.message
          : undefined;
    return {
      ok: false,
      mode,
      error: message,
      detail,
    } satisfies DiscoveryError;
  }
}

export function discoveryFinanceLineLabel(financeLine: FinanceLine): string {
  return FINANCE_LINE_LABELS[financeLine];
}

export function listPlaybookIds(): PlaybookId[] {
  return [...PLAYBOOKS.map((playbook) => playbook.id), "custom"];
}

export { parseChargesFilter, parseLimit, parsePage, todayIso };
