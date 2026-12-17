import {
  advancedSearchCompanies,
  CompaniesHouseError,
  getCompanyOfficers,
  getCompanyPSCs,
  getCompanyProfile,
  getRateLimitStatus,
  isCompaniesHouseConfigured,
  searchCompanies,
  searchOfficers,
} from "@/lib/companies-house/client";
import type {
  AdvancedSearchParams,
  CompaniesHouseAddress,
  OfficerItem,
  PscItem,
} from "@/lib/companies-house/types";
import { extractOfficerIdFromPath } from "./decision-maker";
import { buildDemoRecords, type DemoRecord } from "./demo-data";
import {
  findMatchingOfficerForPsc,
  isNonUkLocation,
  joinAddressParts,
  normalizePersonName,
} from "./format";
import {
  COMPANY_TYPE_OPTIONS,
  parseSicCodes,
  resolveDirectorSicCodes,
  TARGET_INDUSTRY_SIC_CODES,
} from "./playbooks";
import type {
  CompanyDirectoryItem,
  CompanyStatusFilter,
  DirectoryPersonCompanyMatch,
  DirectoryPersonRow,
  DirectorsCompanySearchResult,
  DirectorsOfficerSearchResult,
  DirectorsSearchError,
  OfficerDirectoryItem,
  OfficerSummary,
  PaginationMeta,
  PeopleStatusFilter,
  PeopleViewFilter,
  PscSummary,
  ScanPaginationMeta,
} from "./types";

const COMPANY_NUMBER_TOKEN = /^(?:[A-Z]{2}\d{6}|\d{6,8}|DEMO\d{4})$/i;
const RATE_BUFFER = 15;
const BATCH_SIZE = 4;
const MAX_RESIDENCY_SCAN_COMPANIES = 20;
const STANDARD_SEARCH_MAX_RESULTS = 1000;
const ADVANCED_SEARCH_MAX_RESULTS = 5000;

export type DirectorsCompanySearchFilters = {
  q?: string;
  residency?: string;
  sicCodes?: string;
  companyType?: string;
  status?: CompanyStatusFilter;
  peopleStatus?: PeopleStatusFilter;
  peopleView?: PeopleViewFilter;
  page?: number;
  pageSize?: number;
  scanOffset?: number;
};

export type DirectorsOfficerSearchFilters = {
  q?: string;
  page?: number;
  pageSize?: number;
};

export function parseCompanyNumbersInput(query: string): string[] | null {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const tokens = trimmed
    .split(/[\s,;]+/)
    .map((token) => token.trim())
    .filter(Boolean);

  if (tokens.length === 0) return null;
  if (!tokens.every((token) => COMPANY_NUMBER_TOKEN.test(token))) {
    return null;
  }

  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const token of tokens) {
    const upper = token.toUpperCase();
    const padded = /^\d{6,7}$/.test(upper) ? upper.padStart(8, "0") : upper;
    if (!seen.has(padded)) {
      seen.add(padded);
      normalized.push(padded);
    }
  }

  return normalized.length ? normalized : null;
}

function clampCompanyPageSize(size?: number): 5 | 10 | 15 {
  if (size === 10 || size === 15) return size;
  return 5;
}

function clampOfficerPageSize(size?: number): 5 | 10 | 20 {
  if (size === 5 || size === 20) return size;
  return 10;
}

function safePage(page?: number): number {
  if (page == null || !Number.isFinite(page)) return 1;
  return Math.max(1, Math.floor(page));
}

function safeScanOffset(offset?: number): number {
  if (offset == null || !Number.isFinite(offset)) return 0;
  return Math.max(0, Math.floor(offset));
}

export function buildPaginationMeta(params: {
  requestedPage: number;
  pageSize: number;
  totalResults: number;
  maxReachable?: number;
}): PaginationMeta {
  const totalResults = Math.max(0, params.totalResults);
  const maxReachable = params.maxReachable ?? totalResults;
  const reachableResults = Math.min(totalResults, maxReachable);
  const isCapped = totalResults > maxReachable;
  const totalPages = Math.max(
    1,
    Math.ceil(Math.max(1, reachableResults) / params.pageSize),
  );
  const page = Math.min(safePage(params.requestedPage), totalPages);
  const startIndex = (page - 1) * params.pageSize;

  return {
    page,
    pageSize: params.pageSize,
    totalResults,
    reachableResults,
    totalPages: reachableResults === 0 ? 1 : totalPages,
    startIndex,
    hasPreviousPage: page > 1,
    hasNextPage: reachableResults > 0 && page < totalPages,
    isCapped,
  };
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

function mapOfficerItem(item: OfficerItem): OfficerSummary {
  const location = item.country_of_residence || item.nationality || null;
  const appointmentsPath = item.links?.officer?.appointments;
  return {
    id: extractOfficerIdFromPath(appointmentsPath) ?? undefined,
    name: item.name?.trim() || "Unknown officer",
    role: item.officer_role?.trim() || "officer",
    appointedOn: item.appointed_on ?? null,
    resignedOn: item.resigned_on ?? null,
    dateOfBirth: item.date_of_birth ?? null,
    nationality: item.nationality ?? null,
    countryOfResidence: item.country_of_residence ?? null,
    occupation: item.occupation ?? null,
    isNonUk: isNonUkLocation(location) === true,
    appointmentCount: null,
    appointmentCountSource: "companies-house",
    active: !item.resigned_on,
  };
}

function buildIdentificationSummary(psc: PscItem): string | null {
  const id = psc.identification;
  if (!id) return null;
  const parts = [
    id.legal_form,
    id.place_registered || id.country_registered,
    id.registration_number ? `Reg. ${id.registration_number}` : null,
  ].filter((part): part is string => Boolean(part && part.trim()));
  return parts.length ? parts.join(" · ") : null;
}

function mapPscItem(item: PscItem): PscSummary {
  const location =
    item.country_of_residence ||
    item.nationality ||
    item.address?.country ||
    item.identification?.country_registered ||
    null;
  return {
    name: item.name?.trim() || "Unknown PSC",
    kind: item.kind ?? null,
    countryOfResidence: item.country_of_residence ?? null,
    nationality: item.nationality ?? null,
    dateOfBirth: item.date_of_birth ?? null,
    identificationSummary: buildIdentificationSummary(item),
    isNonUk: isNonUkLocation(location) === true,
    naturesOfControl: item.natures_of_control ?? [],
    notifiedOn: item.notified_on ?? null,
    ceasedOn: item.ceased_on ?? null,
  };
}

function collectNonUkCountries(
  officers: OfficerSummary[],
  pscs: PscSummary[],
): string[] {
  return Array.from(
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
}

function mapDemoRecordToDirectoryItem(record: DemoRecord): CompanyDirectoryItem {
  const officers: OfficerSummary[] = record.officers.map((officer) => {
    const location = officer.countryOfResidence || officer.nationality || null;
    const slug = officer.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    return {
      id: `demo-${slug}`,
      name: officer.name,
      role: officer.role,
      appointedOn: officer.appointedOn ?? null,
      resignedOn: null,
      dateOfBirth: null,
      nationality: officer.nationality ?? null,
      countryOfResidence: officer.countryOfResidence ?? null,
      occupation: officer.occupation ?? null,
      isNonUk: isNonUkLocation(location) === true,
      appointmentCount: officer.appointmentCount,
      appointmentCountSource: "demo",
      active: true,
    };
  });

  const pscs: PscSummary[] = record.pscs.map((psc) => {
    const location = psc.countryOfResidence || psc.nationality || null;
    return {
      name: psc.name,
      kind: psc.kind,
      countryOfResidence: psc.countryOfResidence ?? null,
      nationality: psc.nationality ?? null,
      dateOfBirth: null,
      identificationSummary: null,
      isNonUk: isNonUkLocation(location) === true,
      naturesOfControl: psc.naturesOfControl,
      notifiedOn: psc.notifiedOn ?? null,
      ceasedOn: null,
    };
  });

  const nonUkCountries = collectNonUkCountries(officers, pscs);

  return {
    companyNumber: record.search.companyNumber,
    companyName: record.search.companyName,
    companyStatus: record.search.companyStatus,
    companyType: record.search.companyType,
    incorporatedAt: record.search.incorporatedAt,
    registeredOffice: record.search.registeredOffice,
    sicCodes: record.search.sicCodes,
    officers,
    officersTotalCount: officers.length,
    activeOfficersCount: officers.filter((o) => o.active).length,
    resignedOfficersCount: officers.filter((o) => !o.active).length,
    pscs,
    pscsTotalCount: pscs.length,
    activePscsCount: pscs.filter((p) => !p.ceasedOn).length,
    ceasedPscsCount: pscs.filter((p) => Boolean(p.ceasedOn)).length,
    nonUkResidency: nonUkCountries.length > 0,
    nonUkCountries,
    lookupStatus: "loaded",
    isDemo: true,
  };
}

function describeCompanySearch(params: {
  q?: string;
  residency?: string;
  sicCodes?: string[];
  companyType?: string;
  status: CompanyStatusFilter;
  companyNumbers?: string[] | null;
}): string {
  const parts: string[] = [];
  if (params.companyNumbers?.length) {
    parts.push(
      `${params.companyNumbers.length} company number${params.companyNumbers.length === 1 ? "" : "s"}`,
    );
  } else if (params.q?.trim()) {
    parts.push(`Query “${params.q.trim()}”`);
  }
  if (params.residency?.trim()) {
    parts.push(`Residency “${params.residency.trim()}”`);
  }
  if (params.sicCodes?.length) {
    const isAllTargetSics =
      params.sicCodes.length === TARGET_INDUSTRY_SIC_CODES.length &&
      params.sicCodes.every((code) => TARGET_INDUSTRY_SIC_CODES.includes(code));
    parts.push(
      isAllTargetSics
        ? `Target property & dev SICs (${params.sicCodes.join(", ")})`
        : `SIC ${params.sicCodes.join(", ")}`,
    );
  }
  if (params.companyType?.trim()) {
    const label =
      COMPANY_TYPE_OPTIONS.find((opt) => opt.value === params.companyType)
        ?.label ?? params.companyType;
    parts.push(label);
  }
  parts.push(
    params.status === "active" ? "Active companies only" : "All statuses",
  );
  return parts.join(" · ");
}

type SeedCompany = {
  companyNumber: string;
  companyName?: string | null;
  companyStatus?: string | null;
  companyType?: string | null;
  incorporatedAt?: string | null;
  registeredOffice?: string | null;
  sicCodes?: string[];
};

async function enrichCompanyDirectoryBatch(
  seeds: SeedCompany[],
  options: { fetchProfile: boolean },
): Promise<CompanyDirectoryItem[]> {
  const results: CompanyDirectoryItem[] = new Array(seeds.length);
  let rateLimited = false;

  for (let offset = 0; offset < seeds.length; offset += BATCH_SIZE) {
    const batch = seeds.slice(offset, offset + BATCH_SIZE);
    const rateNow = getRateLimitStatus();

    if (rateNow.remaining < RATE_BUFFER) {
      rateLimited = true;
      batch.forEach((seed, batchIdx) => {
        results[offset + batchIdx] = {
          companyNumber: seed.companyNumber,
          companyName: seed.companyName?.trim() || `Company ${seed.companyNumber}`,
          companyStatus: seed.companyStatus ?? null,
          companyType: seed.companyType ?? null,
          incorporatedAt: seed.incorporatedAt ?? null,
          registeredOffice: seed.registeredOffice ?? null,
          sicCodes: seed.sicCodes ?? [],
          officers: [],
          officersTotalCount: 0,
          activeOfficersCount: 0,
          resignedOfficersCount: 0,
          pscs: [],
          pscsTotalCount: 0,
          activePscsCount: 0,
          ceasedPscsCount: 0,
          nonUkResidency: false,
          nonUkCountries: [],
          lookupStatus: "skipped_rate_limit",
          lookupError:
            "Skipped to preserve the Companies House 5-minute rate budget.",
          isDemo: false,
        };
      });
      continue;
    }

    await Promise.all(
      batch.map(async (seed, batchIdx) => {
        const idx = offset + batchIdx;
        try {
          const [profile, officersRes, pscsRes] = await Promise.all([
            options.fetchProfile
              ? getCompanyProfile(seed.companyNumber)
              : Promise.resolve(null),
            getCompanyOfficers(seed.companyNumber, 50),
            getCompanyPSCs(seed.companyNumber, 50),
          ]);

          if (options.fetchProfile && !profile && !officersRes && !pscsRes) {
            results[idx] = {
              companyNumber: seed.companyNumber,
              companyName:
                seed.companyName?.trim() || `Company ${seed.companyNumber}`,
              companyStatus: seed.companyStatus ?? null,
              companyType: seed.companyType ?? null,
              incorporatedAt: seed.incorporatedAt ?? null,
              registeredOffice: seed.registeredOffice ?? null,
              sicCodes: seed.sicCodes ?? [],
              officers: [],
              officersTotalCount: 0,
              activeOfficersCount: 0,
              resignedOfficersCount: 0,
              pscs: [],
              pscsTotalCount: 0,
              activePscsCount: 0,
              ceasedPscsCount: 0,
              nonUkResidency: false,
              nonUkCountries: [],
              lookupStatus: "not_found",
              lookupError: "Company number not found on Companies House.",
              isDemo: false,
            };
            return;
          }

          const officers = (officersRes?.items ?? []).map(mapOfficerItem);
          const pscs = (pscsRes?.items ?? []).map(mapPscItem);

          const activeOfficersCount =
            officersRes?.active_count ??
            officers.filter((o) => o.active).length;
          const resignedOfficersCount =
            officersRes?.resigned_count ??
            officers.filter((o) => !o.active).length;
          const officersTotalCount =
            officersRes?.total_results ?? officers.length;

          const activePscsCount =
            pscsRes?.active_count ?? pscs.filter((p) => !p.ceasedOn).length;
          const ceasedPscsCount =
            pscsRes?.ceased_count ?? pscs.filter((p) => Boolean(p.ceasedOn)).length;
          const pscsTotalCount = pscsRes?.total_results ?? pscs.length;

          const nonUkCountries = collectNonUkCountries(officers, pscs);

          results[idx] = {
            companyNumber: seed.companyNumber,
            companyName:
              profile?.company_name?.trim() ||
              seed.companyName?.trim() ||
              `Company ${seed.companyNumber}`,
            companyStatus:
              profile?.company_status ?? seed.companyStatus ?? null,
            companyType: profile?.type ?? seed.companyType ?? null,
            incorporatedAt:
              profile?.date_of_creation ?? seed.incorporatedAt ?? null,
            registeredOffice:
              addressToString(profile?.registered_office_address) ??
              seed.registeredOffice ??
              null,
            sicCodes: profile?.sic_codes ?? seed.sicCodes ?? [],
            officers,
            officersTotalCount,
            activeOfficersCount,
            resignedOfficersCount,
            pscs,
            pscsTotalCount,
            activePscsCount,
            ceasedPscsCount,
            nonUkResidency: nonUkCountries.length > 0,
            nonUkCountries,
            lookupStatus: "loaded",
            isDemo: false,
          };
        } catch (error) {
          results[idx] = {
            companyNumber: seed.companyNumber,
            companyName:
              seed.companyName?.trim() || `Company ${seed.companyNumber}`,
            companyStatus: seed.companyStatus ?? null,
            companyType: seed.companyType ?? null,
            incorporatedAt: seed.incorporatedAt ?? null,
            registeredOffice: seed.registeredOffice ?? null,
            sicCodes: seed.sicCodes ?? [],
            officers: [],
            officersTotalCount: 0,
            activeOfficersCount: 0,
            resignedOfficersCount: 0,
            pscs: [],
            pscsTotalCount: 0,
            activePscsCount: 0,
            ceasedPscsCount: 0,
            nonUkResidency: false,
            nonUkCountries: [],
            lookupStatus: "error",
            lookupError:
              error instanceof CompaniesHouseError
                ? error.message
                : "Could not load officers and PSCs for this company.",
            isDemo: false,
          };
        }
      }),
    );
  }

  void rateLimited;
  return results;
}

function maxIsoDate(a?: string | null, b?: string | null): string | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return a >= b ? a : b;
}

function minIsoDate(a?: string | null, b?: string | null): string | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return a <= b ? a : b;
}

export const NON_UK_QUERY_TOKENS = new Set([
  "non-uk",
  "non uk",
  "overseas",
  "foreign",
  "international",
]);

export const UK_WIDE_QUERY_TOKENS = new Set([
  "uk",
  "u.k.",
  "united kingdom",
  "great britain",
  "gb",
  "gbr",
  "britain",
  "british",
]);

export const UK_CONSTITUENT_TOKENS = [
  "england",
  "wales",
  "scotland",
  "northern ireland",
];

export const RESIDENCY_ALIASES: Record<string, string[]> = {
  uae: ["united arab emirates", "emirati", "uae"],
  "u.a.e.": ["united arab emirates", "emirati", "uae"],
  dubai: ["united arab emirates", "emirati", "dubai"],
  "abu dhabi": ["united arab emirates", "emirati", "abu dhabi"],
  hk: ["hong kong", "hong konger"],
  usa: ["united states", "united states of america", "american", "usa"],
  us: ["united states", "united states of america", "american", "usa"],
  "u.s.": ["united states", "united states of america", "american", "usa"],
  "u.s.a.": ["united states", "united states of america", "american", "usa"],
  america: ["united states", "united states of america", "american"],
  "united states": ["united states", "united states of america", "american", "usa"],
  bvi: ["british virgin islands", "virgin islands"],
  ksa: ["saudi arabia", "saudi"],
  saudi: ["saudi arabia", "saudi"],
  france: ["france", "french"],
  french: ["france", "french"],
  germany: ["germany", "german"],
  german: ["germany", "german"],
  spain: ["spain", "spanish"],
  spanish: ["spain", "spanish"],
  ireland: ["ireland", "irish"],
  irish: ["ireland", "irish"],
  netherlands: ["netherlands", "dutch"],
  holland: ["netherlands", "dutch"],
  dutch: ["netherlands", "dutch"],
  belgium: ["belgium", "belgian"],
  belgian: ["belgium", "belgian"],
  portugal: ["portugal", "portuguese"],
  portuguese: ["portugal", "portuguese"],
  poland: ["poland", "polish"],
  polish: ["poland", "polish"],
  greece: ["greece", "greek"],
  greek: ["greece", "greek"],
  australia: ["australia", "australian"],
  australian: ["australia", "australian"],
  canada: ["canada", "canadian"],
  canadian: ["canada", "canadian"],
  "south africa": ["south africa", "south african"],
  japan: ["japan", "japanese"],
  japanese: ["japan", "japanese"],
  israel: ["israel", "israeli"],
  israeli: ["israel", "israeli"],
  turkey: ["turkey", "turkish", "turkiye", "türkiye"],
  turkish: ["turkey", "turkish", "turkiye", "türkiye"],
  turkiye: ["turkey", "turkish", "turkiye", "türkiye"],
  "türkiye": ["turkey", "turkish", "turkiye", "türkiye"],
  england: ["england", "english"],
  english: ["england", "english"],
  scotland: ["scotland", "scottish"],
  scottish: ["scotland", "scottish"],
  wales: ["wales", "welsh"],
  welsh: ["wales", "welsh"],
  "northern ireland": ["northern ireland", "northern irish"],
  "northern irish": ["northern ireland", "northern irish"],
  austria: ["austria", "austrian"],
  austrian: ["austria", "austrian"],
  denmark: ["denmark", "danish"],
  danish: ["denmark", "danish"],
  norway: ["norway", "norwegian"],
  norwegian: ["norway", "norwegian"],
  finland: ["finland", "finnish"],
  finnish: ["finland", "finnish"],
  russia: ["russia", "russian"],
  russian: ["russia", "russian"],
  brazil: ["brazil", "brazilian"],
  brazilian: ["brazil", "brazilian"],
  mexico: ["mexico", "mexican"],
  mexican: ["mexico", "mexican"],
  cyprus: ["cyprus", "cypriot"],
  singapore: ["singapore", "singaporean"],
  switzerland: ["switzerland", "swiss"],
  swiss: ["switzerland", "swiss"],
  china: ["china", "chinese"],
  india: ["india", "indian"],
  nigeria: ["nigeria", "nigerian"],
  malaysia: ["malaysia", "malaysian"],
  qatar: ["qatar", "qatari"],
  kuwait: ["kuwait", "kuwaiti"],
  lebanon: ["lebanon", "lebanese"],
  italy: ["italy", "italian"],
  italian: ["italy", "italian"],
  sweden: ["sweden", "swedish"],
  swedish: ["sweden", "swedish"],
};

const CANONICAL_COUNTRY_SEED_MAP: Record<string, string> = {
  uae: "United Arab Emirates",
  "u.a.e.": "United Arab Emirates",
  dubai: "United Arab Emirates",
  "abu dhabi": "United Arab Emirates",
  hk: "Hong Kong",
  usa: "United States",
  us: "United States",
  "u.s.": "United States",
  "u.s.a.": "United States",
  america: "United States",
  bvi: "British Virgin Islands",
  ksa: "Saudi Arabia",
  saudi: "Saudi Arabia",
  french: "France",
  german: "Germany",
  spanish: "Spain",
  irish: "Ireland",
  holland: "Netherlands",
  dutch: "Netherlands",
  belgian: "Belgium",
  portuguese: "Portugal",
  polish: "Poland",
  greek: "Greece",
  australian: "Australia",
  canadian: "Canada",
  japanese: "Japan",
  israeli: "Israel",
  turkish: "Turkey",
  austrian: "Austria",
  danish: "Denmark",
  norwegian: "Norway",
  finnish: "Finland",
  russian: "Russia",
  brazilian: "Brazil",
  mexican: "Mexico",
  swiss: "Switzerland",
  italian: "Italy",
  swedish: "Sweden",
};

export function canonicalCountryForLocationSeed(
  residency: string,
): string | null {
  const trimmed = residency.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (
    NON_UK_QUERY_TOKENS.has(lower) ||
    UK_WIDE_QUERY_TOKENS.has(lower) ||
    UK_CONSTITUENT_TOKENS.includes(lower)
  ) {
    return null;
  }
  return CANONICAL_COUNTRY_SEED_MAP[lower] ?? trimmed;
}

export function matchesResidencyFilter(
  person: Pick<
    DirectoryPersonRow,
    "countryOfResidence" | "nationality" | "identificationSummary" | "isNonUk"
  >,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  if (NON_UK_QUERY_TOKENS.has(q)) {
    return person.isNonUk === true;
  }

  const haystack = [
    person.countryOfResidence,
    person.nationality,
    person.identificationSummary,
  ]
    .filter((value): value is string => Boolean(value))
    .join(" ")
    .toLowerCase();

  if (UK_WIDE_QUERY_TOKENS.has(q)) {
    return (
      !person.isNonUk &&
      Boolean(person.countryOfResidence || person.nationality)
    );
  }

  if (UK_CONSTITUENT_TOKENS.includes(q)) {
    if (haystack.includes(q)) return true;
    const mentionsOtherConstituent = UK_CONSTITUENT_TOKENS.some(
      (token) => token !== q && haystack.includes(token),
    );
    if (mentionsOtherConstituent) return false;
    return (
      !person.isNonUk &&
      Boolean(person.countryOfResidence || person.nationality)
    );
  }

  if (!haystack) return false;

  const candidates = RESIDENCY_ALIASES[q] ?? [q];
  return candidates.some((candidate) => haystack.includes(candidate));
}

export function buildDirectoryPeopleRows(
  companies: CompanyDirectoryItem[],
  options: {
    peopleStatus: PeopleStatusFilter;
    peopleView: PeopleViewFilter;
    residency?: string;
  },
): DirectoryPersonRow[] {
  const { peopleStatus, peopleView, residency } = options;
  const includeOfficers = peopleView !== "pscs";
  const includePscs = peopleView !== "officers";

  type MutableRow = {
    key: string;
    officerId: string | null;
    name: string;
    isOfficer: boolean;
    isPsc: boolean;
    active: boolean;
    roles: Set<string>;
    pscKind: string | null;
    naturesOfControl: Set<string>;
    occupation: string | null;
    dateOfBirth: { month?: number; year?: number } | null;
    identificationSummary: string | null;
    countryOfResidence: string | null;
    nationality: string | null;
    isNonUk: boolean;
    appointmentCount: number | null;
    earliestDate: string | null;
    latestDate: string | null;
    companyMap: Map<string, DirectoryPersonCompanyMatch>;
    isDemo: boolean;
  };

  const rowsByKey = new Map<string, MutableRow>();

  function getOrCreateRow(params: {
    key: string;
    officerId: string | null;
    name: string;
    isDemo: boolean;
  }): MutableRow {
    const existing = rowsByKey.get(params.key);
    if (existing) return existing;
    const created: MutableRow = {
      key: params.key,
      officerId: params.officerId,
      name: params.name,
      isOfficer: false,
      isPsc: false,
      active: false,
      roles: new Set<string>(),
      pscKind: null,
      naturesOfControl: new Set<string>(),
      occupation: null,
      dateOfBirth: null,
      identificationSummary: null,
      countryOfResidence: null,
      nationality: null,
      isNonUk: false,
      appointmentCount: null,
      earliestDate: null,
      latestDate: null,
      companyMap: new Map<string, DirectoryPersonCompanyMatch>(),
      isDemo: params.isDemo,
    };
    rowsByKey.set(params.key, created);
    return created;
  }

  function getOrCreateCompanyMatch(
    row: MutableRow,
    company: CompanyDirectoryItem,
  ): DirectoryPersonCompanyMatch {
    const existing = row.companyMap.get(company.companyNumber);
    if (existing) return existing;
    const match: DirectoryPersonCompanyMatch = {
      companyNumber: company.companyNumber,
      companyName: company.companyName,
      companyStatus: company.companyStatus ?? null,
      companyType: company.companyType ?? null,
      roles: [],
      isPsc: false,
      pscKind: null,
      naturesOfControl: [],
      appointedOn: null,
      resignedOn: null,
      notifiedOn: null,
      ceasedOn: null,
      active: false,
    };
    row.companyMap.set(company.companyNumber, match);
    return match;
  }

  for (const company of companies) {
    if (company.lookupStatus !== "loaded") continue;

    if (includeOfficers) {
      for (const officer of company.officers) {
        if (peopleStatus === "active" && !officer.active) continue;

        const key = officer.id
          ? `officer:${officer.id}`
          : `name:${normalizePersonName(officer.name) || officer.name.toLowerCase()}::${company.companyNumber}`;

        const row = getOrCreateRow({
          key,
          officerId: officer.id ?? null,
          name: officer.name,
          isDemo: company.isDemo,
        });

        row.isOfficer = true;
        if (officer.active) row.active = true;
        row.roles.add(officer.role);
        if (!row.occupation && officer.occupation) {
          row.occupation = officer.occupation;
        }
        if (!row.dateOfBirth && officer.dateOfBirth) {
          row.dateOfBirth = officer.dateOfBirth;
        }
        if (!row.countryOfResidence && officer.countryOfResidence) {
          row.countryOfResidence = officer.countryOfResidence;
        }
        if (!row.nationality && officer.nationality) {
          row.nationality = officer.nationality;
        }
        if (officer.isNonUk) row.isNonUk = true;
        if (officer.appointmentCount != null) {
          row.appointmentCount = Math.max(
            row.appointmentCount ?? 0,
            officer.appointmentCount,
          );
        }
        row.earliestDate = minIsoDate(row.earliestDate, officer.appointedOn);
        row.latestDate = maxIsoDate(row.latestDate, officer.appointedOn);

        const match = getOrCreateCompanyMatch(row, company);
        if (!match.roles.includes(officer.role)) {
          match.roles.push(officer.role);
        }
        if (officer.active) match.active = true;
        match.appointedOn = maxIsoDate(match.appointedOn, officer.appointedOn);
        if (!officer.active && !match.resignedOn && officer.resignedOn) {
          match.resignedOn = officer.resignedOn;
        }
      }
    }

    if (includePscs) {
      for (const psc of company.pscs) {
        const isActivePsc = !psc.ceasedOn;
        if (peopleStatus === "active" && !isActivePsc) continue;

        const matchedOfficer = findMatchingOfficerForPsc(
          psc.name,
          company.officers,
        );
        const resolvedOfficerId = matchedOfficer?.id ?? null;
        const key = resolvedOfficerId
          ? `officer:${resolvedOfficerId}`
          : matchedOfficer
            ? `name:${normalizePersonName(matchedOfficer.name) || matchedOfficer.name.toLowerCase()}::${company.companyNumber}`
            : `name:${normalizePersonName(psc.name) || psc.name.toLowerCase()}::${company.companyNumber}`;

        const row = getOrCreateRow({
          key,
          officerId: resolvedOfficerId,
          name: matchedOfficer?.name ?? psc.name,
          isDemo: company.isDemo,
        });

        row.isPsc = true;
        if (isActivePsc) row.active = true;
        if (!row.pscKind && psc.kind) row.pscKind = psc.kind;
        for (const nature of psc.naturesOfControl ?? []) {
          row.naturesOfControl.add(nature);
        }
        if (!row.dateOfBirth && psc.dateOfBirth) {
          row.dateOfBirth = psc.dateOfBirth;
        }
        if (!row.identificationSummary && psc.identificationSummary) {
          row.identificationSummary = psc.identificationSummary;
        }
        if (!row.countryOfResidence && psc.countryOfResidence) {
          row.countryOfResidence = psc.countryOfResidence;
        }
        if (!row.nationality && psc.nationality) {
          row.nationality = psc.nationality;
        }
        if (psc.isNonUk) row.isNonUk = true;
        if (matchedOfficer?.appointmentCount != null) {
          row.appointmentCount = Math.max(
            row.appointmentCount ?? 0,
            matchedOfficer.appointmentCount,
          );
        }
        row.earliestDate = minIsoDate(row.earliestDate, psc.notifiedOn);
        row.latestDate = maxIsoDate(row.latestDate, psc.notifiedOn);

        const match = getOrCreateCompanyMatch(row, company);
        match.isPsc = true;
        if (!match.pscKind && psc.kind) match.pscKind = psc.kind;
        for (const nature of psc.naturesOfControl ?? []) {
          if (!match.naturesOfControl.includes(nature)) {
            match.naturesOfControl.push(nature);
          }
        }
        if (isActivePsc) match.active = true;
        match.notifiedOn = maxIsoDate(match.notifiedOn, psc.notifiedOn);
        if (psc.ceasedOn && !match.ceasedOn) {
          match.ceasedOn = psc.ceasedOn;
        }
      }
    }
  }

  return Array.from(rowsByKey.values())
    .map((row): DirectoryPersonRow => {
      const companiesList = Array.from(row.companyMap.values()).sort(
        (left, right) => {
          if (left.active !== right.active) return left.active ? -1 : 1;
          const leftDate = maxIsoDate(left.appointedOn, left.notifiedOn) ?? "";
          const rightDate =
            maxIsoDate(right.appointedOn, right.notifiedOn) ?? "";
          return rightDate.localeCompare(leftDate);
        },
      );
      const primary = companiesList[0];
      return {
        key: row.key,
        officerId: row.officerId,
        name: row.name,
        isOfficer: row.isOfficer,
        isPsc: row.isPsc,
        active: row.active,
        roles: Array.from(row.roles),
        pscKind: row.pscKind,
        naturesOfControl: Array.from(row.naturesOfControl),
        occupation: row.occupation,
        dateOfBirth: row.dateOfBirth,
        identificationSummary: row.identificationSummary,
        countryOfResidence: row.countryOfResidence,
        nationality: row.nationality,
        isNonUk: row.isNonUk,
        appointmentCount: row.appointmentCount,
        earliestDate: row.earliestDate,
        latestDate: row.latestDate,
        companies: companiesList,
        primaryCompanyNumber: primary?.companyNumber ?? "",
        primaryCompanyName: primary?.companyName ?? "",
        isDemo: row.isDemo,
      };
    })
    .filter((row) =>
      residency?.trim() ? matchesResidencyFilter(row, residency) : true,
    )
    .sort((left, right) => {
      if (left.active !== right.active) return left.active ? -1 : 1;
      if (left.isNonUk !== right.isNonUk) return left.isNonUk ? -1 : 1;
      const apptDiff =
        (right.appointmentCount ?? 0) - (left.appointmentCount ?? 0);
      if (apptDiff !== 0) return apptDiff;
      const dateDiff = (right.latestDate ?? "").localeCompare(
        left.latestDate ?? "",
      );
      if (dateDiff !== 0) return dateDiff;
      return left.name.localeCompare(right.name);
    });
}

function collectFailedCompanies(
  items: CompanyDirectoryItem[],
): Array<{ companyNumber: string; companyName: string; reason: string }> {
  return items
    .filter((item) => item.lookupStatus !== "loaded")
    .map((item) => ({
      companyNumber: item.companyNumber,
      companyName: item.companyName,
      reason:
        item.lookupError ||
        "Officers and PSCs could not be loaded for this company.",
    }));
}

export async function scanCompanyDirectoryForResidency(
  seeds: SeedCompany[],
  options: {
    fetchProfile: boolean;
    targetPeopleCount: number;
    peopleStatus: PeopleStatusFilter;
    peopleView: PeopleViewFilter;
    residency: string;
    enrichBatch?: typeof enrichCompanyDirectoryBatch;
    remainingBudget?: () => number;
  },
): Promise<{
  items: CompanyDirectoryItem[];
  people: DirectoryPersonRow[];
  companiesScanned: number;
  stoppedForRateLimit: boolean;
}> {
  const cappedSeeds = seeds.slice(0, MAX_RESIDENCY_SCAN_COMPANIES);
  const enrichFn = options.enrichBatch ?? enrichCompanyDirectoryBatch;
  const remainingFn =
    options.remainingBudget ?? (() => getRateLimitStatus().remaining);

  const enrichedItems: CompanyDirectoryItem[] = [];
  let companiesScanned = 0;
  let stoppedForRateLimit = false;
  let matchedPeople: DirectoryPersonRow[] = [];

  for (let offset = 0; offset < cappedSeeds.length; offset += BATCH_SIZE) {
    if (remainingFn() < RATE_BUFFER) {
      stoppedForRateLimit = true;
      break;
    }

    const batch = cappedSeeds.slice(offset, offset + BATCH_SIZE);
    const batchItems = await enrichFn(batch, {
      fetchProfile: options.fetchProfile,
    });
    enrichedItems.push(...batchItems);
    companiesScanned += batchItems.length;

    if (batchItems.some((item) => item.lookupStatus === "skipped_rate_limit")) {
      stoppedForRateLimit = true;
    }

    matchedPeople = buildDirectoryPeopleRows(enrichedItems, {
      peopleStatus: options.peopleStatus,
      peopleView: options.peopleView,
      residency: options.residency,
    });

    if (matchedPeople.length >= options.targetPeopleCount || stoppedForRateLimit) {
      break;
    }
  }

  return {
    items: enrichedItems,
    people: matchedPeople,
    companiesScanned,
    stoppedForRateLimit,
  };
}

export function buildScanPaginationMeta(params: {
  scanOffset: number;
  companiesScanned: number;
  totalCandidateCompanies: number;
  maxReachable: number;
  matchedCount: number;
  stoppedForRateLimit: boolean;
}): ScanPaginationMeta {
  const totalCandidateCompanies = Math.max(0, params.totalCandidateCompanies);
  const reachableCandidateCompanies = Math.min(
    totalCandidateCompanies,
    params.maxReachable,
  );
  const isCapped = totalCandidateCompanies > params.maxReachable;
  const scannedFrom = params.companiesScanned > 0 ? params.scanOffset + 1 : 0;
  const scannedTo = params.scanOffset + params.companiesScanned;
  const hasMoreToScan =
    params.companiesScanned > 0 &&
    scannedTo < reachableCandidateCompanies &&
    !params.stoppedForRateLimit;

  return {
    scanOffset: params.scanOffset,
    scannedFrom,
    scannedTo,
    companiesScanned: params.companiesScanned,
    totalCandidateCompanies,
    reachableCandidateCompanies,
    nextScanOffset: hasMoreToScan ? scannedTo : null,
    hasPreviousBatch: params.scanOffset > 0,
    hasMoreToScan,
    matchedCount: params.matchedCount,
    isCapped,
  };
}

export async function searchDirectorsByCompanies(
  filters: DirectorsCompanySearchFilters,
  now: Date = new Date(),
): Promise<DirectorsCompanySearchResult | DirectorsSearchError> {
  const q = filters.q?.trim() ?? "";
  const residency = filters.residency?.trim() ?? "";
  const companyType = filters.companyType?.trim() ?? "";
  const status: CompanyStatusFilter =
    filters.status === "all" ? "all" : "active";
  const peopleStatus: PeopleStatusFilter =
    filters.peopleStatus === "all" ? "all" : "active";
  const peopleView: PeopleViewFilter =
    filters.peopleView === "officers" || filters.peopleView === "pscs"
      ? filters.peopleView
      : "all";
  const pageSize = clampCompanyPageSize(filters.pageSize);
  const requestedPage = safePage(filters.page);
  const scanOffset = safeScanOffset(filters.scanOffset);
  const explicitNumbers = parseCompanyNumbersInput(q);
  const isOverseasEntity = companyType === "registered-overseas-entity";
  const bypassTargetSic = isOverseasEntity || Boolean(explicitNumbers?.length);
  const sicResolution = resolveDirectorSicCodes(filters.sicCodes, {
    bypass: bypassTargetSic,
  });
  const sicCodes = sicResolution.codes;

  const sicNotices: string[] = [];
  if (sicResolution.ignoredCodes.length > 0) {
    sicNotices.push(
      `Ignored non-target SIC code(s): ${sicResolution.ignoredCodes.join(", ")}. Director search is restricted to target property & development industries.`,
    );
  } else if (isOverseasEntity && sicResolution.skippedForBypass) {
    sicNotices.push(
      "SIC filtering is skipped for Registered Overseas Entities because Companies House does not assign UK SIC codes to them.",
    );
  }

  const live = isCompaniesHouseConfigured();

  if (!live) {
    const allDemo = buildDemoRecords(now);
    const filtered = allDemo.filter((record) => {
      if (explicitNumbers && !companyType) {
        return explicitNumbers.includes(record.search.companyNumber.toUpperCase());
      }
      if (
        status === "active" &&
        record.search.companyStatus.toLowerCase() !== "active"
      ) {
        return false;
      }
      if (q) {
        const needle = q.toLowerCase();
        const matchesCompany =
          record.search.companyName.toLowerCase().includes(needle) ||
          record.search.companyNumber.toLowerCase().includes(needle);
        const matchesPerson =
          record.officers.some((o) => o.name.toLowerCase().includes(needle)) ||
          record.pscs.some((p) => p.name.toLowerCase().includes(needle));
        if (!matchesCompany && !matchesPerson) return false;
      }
      if (
        sicCodes.length &&
        !sicCodes.some((code) => record.search.sicCodes.includes(code))
      ) {
        return false;
      }
      if (companyType && record.search.companyType !== companyType) {
        return false;
      }
      return true;
    });

    const allMapped = filtered.map(mapDemoRecordToDirectoryItem);
    const allPeople = buildDirectoryPeopleRows(allMapped, {
      peopleStatus,
      peopleView,
      residency,
    });
    const pagination = buildPaginationMeta({
      requestedPage,
      pageSize,
      totalResults: allPeople.length,
    });
    const pagePeople = allPeople.slice(
      pagination.startIndex,
      pagination.startIndex + pagination.pageSize,
    );
    const rate = getRateLimitStatus();

    return {
      ok: true,
      mode: "demo",
      searchMode: "companies",
      queryKind: "demo",
      queryDescription: describeCompanySearch({
        q,
        residency,
        sicCodes,
        companyType,
        status,
        companyNumbers: explicitNumbers,
      }),
      items: allMapped,
      people: pagePeople,
      paginationUnit: "individuals",
      failedCompanies: [],
      pagination,
      requestsUsed: 0,
      rateLimit: {
        limit: rate.limit,
        windowSeconds: rate.windowSeconds,
        used: rate.used,
        remaining: rate.remaining,
      },
      fetchedAt: now.toISOString(),
      notice: sicNotices.length ? sicNotices.join(" ") : undefined,
    };
  }

  const rateBefore = getRateLimitStatus();
  const isResidencyScan = Boolean(residency);

  try {
    // Path 1: Explicit company numbers when no advanced filters are set.
    if (explicitNumbers && !companyType) {
      if (isResidencyScan) {
        const clampedScanOffset = Math.min(
          scanOffset,
          Math.max(0, explicitNumbers.length - 1),
        );
        const slice = explicitNumbers.slice(
          clampedScanOffset,
          clampedScanOffset + MAX_RESIDENCY_SCAN_COMPANIES,
        );
        const scanResult = await scanCompanyDirectoryForResidency(
          slice.map((num) => ({ companyNumber: num })),
          {
            fetchProfile: true,
            targetPeopleCount: pageSize,
            peopleStatus,
            peopleView,
            residency,
          },
        );
        const rateAfter = getRateLimitStatus();
        const scanMeta = buildScanPaginationMeta({
          scanOffset: clampedScanOffset,
          companiesScanned: scanResult.companiesScanned,
          totalCandidateCompanies: explicitNumbers.length,
          maxReachable: explicitNumbers.length,
          matchedCount: scanResult.people.length,
          stoppedForRateLimit: scanResult.stoppedForRateLimit,
        });
        const notices: string[] = [
          ...sicNotices,
          `Scanned ${scanMeta.companiesScanned} compan${scanMeta.companiesScanned === 1 ? "y" : "ies"} (${scanMeta.scannedFrom}–${scanMeta.scannedTo} of ${explicitNumbers.length}) for residency “${residency}”.`,
        ];
        if (scanResult.stoppedForRateLimit) {
          notices.push(
            "Stopped early to protect your remaining 5-minute API rate budget.",
          );
        }

        return {
          ok: true,
          mode: "live",
          searchMode: "companies",
          queryKind: "company-numbers",
          queryDescription: describeCompanySearch({
            q,
            residency,
            status,
            companyNumbers: explicitNumbers,
          }),
          items: scanResult.items,
          people: scanResult.people,
          paginationUnit: "scan",
          failedCompanies: collectFailedCompanies(scanResult.items),
          pagination: buildPaginationMeta({
            requestedPage: 1,
            pageSize,
            totalResults: scanResult.people.length,
          }),
          scan: scanMeta,
          requestsUsed: Math.max(0, rateAfter.used - rateBefore.used),
          rateLimit: {
            limit: rateAfter.limit,
            windowSeconds: rateAfter.windowSeconds,
            used: rateAfter.used,
            remaining: rateAfter.remaining,
          },
          fetchedAt: now.toISOString(),
          notice: notices.join(" "),
        };
      }

      const pagination = buildPaginationMeta({
        requestedPage,
        pageSize,
        totalResults: explicitNumbers.length,
      });
      const slice = explicitNumbers.slice(
        pagination.startIndex,
        pagination.startIndex + pagination.pageSize,
      );
      const items = await enrichCompanyDirectoryBatch(
        slice.map((num) => ({ companyNumber: num })),
        { fetchProfile: true },
      );

      const rateAfter = getRateLimitStatus();
      const notices: string[] = [...sicNotices];
      const skippedCount = items.filter(
        (item) => item.lookupStatus === "skipped_rate_limit",
      ).length;
      if (skippedCount > 0) {
        notices.push(
          `${skippedCount} compan${skippedCount === 1 ? "y was" : "ies were"} skipped to protect your remaining 5-minute API rate budget.`,
        );
      }

      return {
        ok: true,
        mode: "live",
        searchMode: "companies",
        queryKind: "company-numbers",
        queryDescription: describeCompanySearch({
          q,
          status,
          companyNumbers: explicitNumbers,
        }),
        items,
        people: buildDirectoryPeopleRows(items, {
          peopleStatus,
          peopleView,
        }),
        paginationUnit: "companies",
        failedCompanies: collectFailedCompanies(items),
        pagination,
        requestsUsed: Math.max(0, rateAfter.used - rateBefore.used),
        rateLimit: {
          limit: rateAfter.limit,
          windowSeconds: rateAfter.windowSeconds,
          used: rateAfter.used,
          remaining: rateAfter.remaining,
        },
        fetchedAt: now.toISOString(),
        notice: notices.length ? notices.join(" ") : undefined,
      };
    }

    const useAdvanced = Boolean(sicCodes.length || companyType || !q);

    if (useAdvanced) {
      if (isResidencyScan) {
        const hasUserCompanyFilter = Boolean(q || sicCodes.length || companyType);
        const locationSeed = !hasUserCompanyFilter
          ? canonicalCountryForLocationSeed(residency)
          : null;
        const isGenericNonUkSeed =
          !hasUserCompanyFilter &&
          NON_UK_QUERY_TOKENS.has(residency.trim().toLowerCase());

        const maxStart = ADVANCED_SEARCH_MAX_RESULTS - MAX_RESIDENCY_SCAN_COMPANIES;
        const clampedScanOffset = Math.min(scanOffset, maxStart);

        const advParams: AdvancedSearchParams = {
          company_name: q || undefined,
          company_status: status === "active" ? "active" : undefined,
          company_type: isGenericNonUkSeed
            ? "registered-overseas-entity"
            : companyType || undefined,
          sic_codes: sicCodes.length ? sicCodes.join(",") : undefined,
          location: locationSeed || undefined,
          start_index: clampedScanOffset,
          size: MAX_RESIDENCY_SCAN_COMPANIES,
        };

        let searchRes = await advancedSearchCompanies(advParams);
        let usedOverseasFallback = false;

        if (
          locationSeed &&
          clampedScanOffset === 0 &&
          (searchRes.items?.length ?? 0) === 0
        ) {
          usedOverseasFallback = true;
          searchRes = await advancedSearchCompanies({
            company_status: status === "active" ? "active" : undefined,
            company_type: "registered-overseas-entity",
            start_index: 0,
            size: MAX_RESIDENCY_SCAN_COMPANIES,
          });
        }

        const rawItems = searchRes.items ?? [];
        const totalCandidateCompanies =
          searchRes.hits ?? searchRes.total_results ?? rawItems.length;

        const seeds: SeedCompany[] = rawItems
          .filter((item) => Boolean(item.company_number?.trim()))
          .map((item) => ({
            companyNumber: item.company_number!.trim(),
            companyName: item.company_name ?? null,
            companyStatus: item.company_status ?? null,
            companyType: item.company_type ?? null,
            incorporatedAt: item.date_of_creation ?? null,
            registeredOffice:
              addressToString(item.registered_office_address) ??
              addressToString(item.address) ??
              item.address?.snippet ??
              null,
            sicCodes: item.sic_codes ?? [],
          }));

        const scanResult = await scanCompanyDirectoryForResidency(seeds, {
          fetchProfile: false,
          targetPeopleCount: pageSize,
          peopleStatus,
          peopleView,
          residency,
        });
        const rateAfter = getRateLimitStatus();

        const scanMeta = buildScanPaginationMeta({
          scanOffset: clampedScanOffset,
          companiesScanned: scanResult.companiesScanned,
          totalCandidateCompanies,
          maxReachable: ADVANCED_SEARCH_MAX_RESULTS,
          matchedCount: scanResult.people.length,
          stoppedForRateLimit: scanResult.stoppedForRateLimit,
        });

        const notices: string[] = [...sicNotices];
        if (scanMeta.companiesScanned > 0) {
          const poolLabel = usedOverseasFallback
            ? "registered overseas entities"
            : isGenericNonUkSeed
              ? "registered overseas entities"
              : locationSeed
                ? `companies linked to “${locationSeed}”`
                : "matching companies";
          notices.push(
            `Scanned ${poolLabel} ${scanMeta.scannedFrom}–${scanMeta.scannedTo} of ${totalCandidateCompanies.toLocaleString("en-GB")} for residency “${residency}”. Companies House does not index officers/PSCs globally by country of residence — use Scan next batch or pair Residency with SIC codes (e.g. 68100,68209) or company numbers.`,
          );
        } else {
          notices.push(
            `No candidate companies were returned to scan for residency “${residency}”. Try pairing Residency with SIC codes (e.g. 68100,68209) or company numbers.`,
          );
        }
        if (scanResult.stoppedForRateLimit) {
          notices.push(
            "Stopped early to protect your remaining 5-minute API rate budget.",
          );
        }

        return {
          ok: true,
          mode: "live",
          searchMode: "companies",
          queryKind: "advanced",
          queryDescription: describeCompanySearch({
            q,
            residency,
            sicCodes,
            companyType,
            status,
          }),
          items: scanResult.items,
          people: scanResult.people,
          paginationUnit: "scan",
          failedCompanies: collectFailedCompanies(scanResult.items),
          pagination: buildPaginationMeta({
            requestedPage: 1,
            pageSize,
            totalResults: scanResult.people.length,
          }),
          scan: scanMeta,
          requestsUsed: Math.max(0, rateAfter.used - rateBefore.used),
          rateLimit: {
            limit: rateAfter.limit,
            windowSeconds: rateAfter.windowSeconds,
            used: rateAfter.used,
            remaining: rateAfter.remaining,
          },
          fetchedAt: now.toISOString(),
          notice: notices.join(" "),
        };
      }

      const maxStart = ADVANCED_SEARCH_MAX_RESULTS - pageSize;
      const clampedStart = Math.min(
        Math.max(0, (requestedPage - 1) * pageSize),
        maxStart,
      );

      const advParams: AdvancedSearchParams = {
        company_name: q || undefined,
        company_status: status === "active" ? "active" : undefined,
        company_type: companyType || undefined,
        sic_codes: sicCodes.length ? sicCodes.join(",") : undefined,
        start_index: clampedStart,
        size: pageSize,
      };

      const searchRes = await advancedSearchCompanies(advParams);
      const rawItems = searchRes.items ?? [];
      const totalResults =
        searchRes.hits ?? searchRes.total_results ?? rawItems.length;

      const pagination = buildPaginationMeta({
        requestedPage,
        pageSize,
        totalResults,
        maxReachable: ADVANCED_SEARCH_MAX_RESULTS,
      });

      const seeds: SeedCompany[] = rawItems
        .filter((item) => Boolean(item.company_number?.trim()))
        .map((item) => ({
          companyNumber: item.company_number!.trim(),
          companyName: item.company_name ?? null,
          companyStatus: item.company_status ?? null,
          companyType: item.company_type ?? null,
          incorporatedAt: item.date_of_creation ?? null,
          registeredOffice:
            addressToString(item.registered_office_address) ??
            addressToString(item.address) ??
            item.address?.snippet ??
            null,
          sicCodes: item.sic_codes ?? [],
        }));

      const items = await enrichCompanyDirectoryBatch(seeds, {
        fetchProfile: false,
      });
      const rateAfter = getRateLimitStatus();

      const notices: string[] = [...sicNotices];
      if (pagination.isCapped) {
        notices.push(
          `Companies House returned ${totalResults.toLocaleString("en-GB")} matches; pagination is capped at the first ${ADVANCED_SEARCH_MAX_RESULTS.toLocaleString("en-GB")} results. Narrow your filters to inspect deeper matches.`,
        );
      }
      const skippedCount = items.filter(
        (item) => item.lookupStatus === "skipped_rate_limit",
      ).length;
      if (skippedCount > 0) {
        notices.push(
          `${skippedCount} compan${skippedCount === 1 ? "y was" : "ies were"} skipped to protect your remaining 5-minute API rate budget.`,
        );
      }

      return {
        ok: true,
        mode: "live",
        searchMode: "companies",
        queryKind: "advanced",
        queryDescription: describeCompanySearch({
          q,
          sicCodes,
          companyType,
          status,
        }),
        items,
        people: buildDirectoryPeopleRows(items, {
          peopleStatus,
          peopleView,
        }),
        paginationUnit: "companies",
        failedCompanies: collectFailedCompanies(items),
        pagination,
        requestsUsed: Math.max(0, rateAfter.used - rateBefore.used),
        rateLimit: {
          limit: rateAfter.limit,
          windowSeconds: rateAfter.windowSeconds,
          used: rateAfter.used,
          remaining: rateAfter.remaining,
        },
        fetchedAt: now.toISOString(),
        notice: notices.length ? notices.join(" ") : undefined,
      };
    }

    // Path 3: Standard company search (/search/companies)
    if (isResidencyScan) {
      const maxStart = STANDARD_SEARCH_MAX_RESULTS - MAX_RESIDENCY_SCAN_COMPANIES;
      const clampedScanOffset = Math.min(scanOffset, maxStart);

      const searchRes = await searchCompanies({
        q,
        items_per_page: MAX_RESIDENCY_SCAN_COMPANIES,
        start_index: clampedScanOffset,
        restrictions: status === "active" ? "active-companies" : undefined,
      });
      const rawItems = searchRes.items ?? [];
      const totalCandidateCompanies = searchRes.total_results ?? rawItems.length;

      const seeds: SeedCompany[] = rawItems
        .filter((item) => Boolean(item.company_number?.trim()))
        .map((item) => ({
          companyNumber: item.company_number!.trim(),
          companyName: item.title ?? item.company_name ?? null,
          companyStatus: item.company_status ?? null,
          companyType: item.company_type ?? null,
          incorporatedAt: item.date_of_creation ?? null,
          registeredOffice:
            item.address_snippet ?? addressToString(item.address) ?? null,
          sicCodes: [],
        }));

      const scanResult = await scanCompanyDirectoryForResidency(seeds, {
        fetchProfile: false,
        targetPeopleCount: pageSize,
        peopleStatus,
        peopleView,
        residency,
      });
      const rateAfter = getRateLimitStatus();

      const scanMeta = buildScanPaginationMeta({
        scanOffset: clampedScanOffset,
        companiesScanned: scanResult.companiesScanned,
        totalCandidateCompanies,
        maxReachable: STANDARD_SEARCH_MAX_RESULTS,
        matchedCount: scanResult.people.length,
        stoppedForRateLimit: scanResult.stoppedForRateLimit,
      });

      const notices: string[] = [];
      if (scanMeta.companiesScanned > 0) {
        notices.push(
          `Scanned companies ${scanMeta.scannedFrom}–${scanMeta.scannedTo} of ${totalCandidateCompanies.toLocaleString("en-GB")} matching “${q}” for residency “${residency}”.`,
        );
      }
      if (scanResult.stoppedForRateLimit) {
        notices.push(
          "Stopped early to protect your remaining 5-minute API rate budget.",
        );
      }

      return {
        ok: true,
        mode: "live",
        searchMode: "companies",
        queryKind: "company-search",
        queryDescription: describeCompanySearch({ q, residency, status }),
        items: scanResult.items,
        people: scanResult.people,
        paginationUnit: "scan",
        failedCompanies: collectFailedCompanies(scanResult.items),
        pagination: buildPaginationMeta({
          requestedPage: 1,
          pageSize,
          totalResults: scanResult.people.length,
        }),
        scan: scanMeta,
        requestsUsed: Math.max(0, rateAfter.used - rateBefore.used),
        rateLimit: {
          limit: rateAfter.limit,
          windowSeconds: rateAfter.windowSeconds,
          used: rateAfter.used,
          remaining: rateAfter.remaining,
        },
        fetchedAt: now.toISOString(),
        notice: notices.length ? notices.join(" ") : undefined,
      };
    }

    const maxStart = STANDARD_SEARCH_MAX_RESULTS - pageSize;
    const clampedStart = Math.min(
      Math.max(0, (requestedPage - 1) * pageSize),
      maxStart,
    );

    const searchRes = await searchCompanies({
      q,
      items_per_page: pageSize,
      start_index: clampedStart,
      restrictions: status === "active" ? "active-companies" : undefined,
    });
    const rawItems = searchRes.items ?? [];
    const totalResults = searchRes.total_results ?? rawItems.length;

    const pagination = buildPaginationMeta({
      requestedPage,
      pageSize,
      totalResults,
      maxReachable: STANDARD_SEARCH_MAX_RESULTS,
    });

    const seeds: SeedCompany[] = rawItems
      .filter((item) => Boolean(item.company_number?.trim()))
      .map((item) => ({
        companyNumber: item.company_number!.trim(),
        companyName: item.title ?? item.company_name ?? null,
        companyStatus: item.company_status ?? null,
        companyType: item.company_type ?? null,
        incorporatedAt: item.date_of_creation ?? null,
        registeredOffice:
          item.address_snippet ?? addressToString(item.address) ?? null,
        sicCodes: [],
      }));

    const items = await enrichCompanyDirectoryBatch(seeds, {
      fetchProfile: false,
    });
    const rateAfter = getRateLimitStatus();

    const notices: string[] = [];
    if (pagination.isCapped) {
      notices.push(
        `Companies House returned ${totalResults.toLocaleString("en-GB")} matches; standard search pagination is capped at the first ${STANDARD_SEARCH_MAX_RESULTS.toLocaleString("en-GB")} results. Add a SIC code or company type to refine.`,
      );
    }
    const skippedCount = items.filter(
      (item) => item.lookupStatus === "skipped_rate_limit",
    ).length;
    if (skippedCount > 0) {
      notices.push(
        `${skippedCount} compan${skippedCount === 1 ? "y was" : "ies were"} skipped to protect your remaining 5-minute API rate budget.`,
      );
    }

    return {
      ok: true,
      mode: "live",
      searchMode: "companies",
      queryKind: "company-search",
      queryDescription: describeCompanySearch({ q, status }),
      items,
      people: buildDirectoryPeopleRows(items, {
        peopleStatus,
        peopleView,
      }),
      paginationUnit: "companies",
      failedCompanies: collectFailedCompanies(items),
      pagination,
      requestsUsed: Math.max(0, rateAfter.used - rateBefore.used),
      rateLimit: {
        limit: rateAfter.limit,
        windowSeconds: rateAfter.windowSeconds,
        used: rateAfter.used,
        remaining: rateAfter.remaining,
      },
      fetchedAt: now.toISOString(),
      notice: notices.length ? notices.join(" ") : undefined,
    };
  } catch (error) {
    if (error instanceof CompaniesHouseError) {
      return {
        ok: false,
        mode: "live",
        error: error.message,
        detail: error.path,
        status: error.status,
      };
    }
    return {
      ok: false,
      mode: "live",
      error: "Could not complete the Companies House directors & PSCs search.",
      status: 502,
    };
  }
}

export async function searchDirectorsByOfficerName(
  filters: DirectorsOfficerSearchFilters,
  now: Date = new Date(),
): Promise<DirectorsOfficerSearchResult | DirectorsSearchError> {
  const q = filters.q?.trim() ?? "";
  const pageSize = clampOfficerPageSize(filters.pageSize);
  const requestedPage = safePage(filters.page);
  const live = isCompaniesHouseConfigured();

  if (!live) {
    const records = buildDemoRecords(now);
    const bySlug = new Map<string, OfficerDirectoryItem>();

    for (const record of records) {
      for (const officer of record.officers) {
        const slug = officer.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
        const existing = bySlug.get(slug);
        const companyEntry = {
          companyNumber: record.search.companyNumber,
          companyName: record.search.companyName,
          role: officer.role,
        };
        if (existing) {
          existing.demoCompanies = [
            ...(existing.demoCompanies ?? []),
            companyEntry,
          ];
        } else {
          const location =
            officer.countryOfResidence || officer.nationality || null;
          bySlug.set(slug, {
            officerId: `demo-${slug}`,
            name: officer.name,
            appointmentCount: officer.appointmentCount,
            dateOfBirth: null,
            addressSnippet: record.search.registeredOffice,
            description: [
              officer.occupation,
              location,
            ]
              .filter(Boolean)
              .join(" · ") || null,
            appointmentsUrl: null,
            demoCompanies: [companyEntry],
            isDemo: true,
          });
        }
      }
    }

    const allOfficers = Array.from(bySlug.values());
    const needle = q.toLowerCase();
    const filtered = needle
      ? allOfficers.filter((item) => {
          const inName = item.name.toLowerCase().includes(needle);
          const inDesc = (item.description ?? "").toLowerCase().includes(needle);
          const inCompany = (item.demoCompanies ?? []).some(
            (c) =>
              c.companyName.toLowerCase().includes(needle) ||
              c.companyNumber.toLowerCase().includes(needle),
          );
          return inName || inDesc || inCompany;
        })
      : allOfficers;

    const pagination = buildPaginationMeta({
      requestedPage,
      pageSize,
      totalResults: filtered.length,
    });
    const pageItems = filtered.slice(
      pagination.startIndex,
      pagination.startIndex + pagination.pageSize,
    );
    const rate = getRateLimitStatus();

    return {
      ok: true,
      mode: "demo",
      searchMode: "officers",
      queryDescription: q
        ? `Officer search “${q}”`
        : "All demo officers across sample companies",
      items: pageItems,
      pagination,
      requestsUsed: 0,
      rateLimit: {
        limit: rate.limit,
        windowSeconds: rate.windowSeconds,
        used: rate.used,
        remaining: rate.remaining,
      },
      fetchedAt: now.toISOString(),
    };
  }

  const rateBefore = getRateLimitStatus();

  try {
    const maxStart = STANDARD_SEARCH_MAX_RESULTS - pageSize;
    const clampedStart = Math.min(
      Math.max(0, (requestedPage - 1) * pageSize),
      maxStart,
    );

    const response = await searchOfficers(q, pageSize, clampedStart);
    const rawItems = response.items ?? [];
    const totalResults = response.total_results ?? rawItems.length;

    const pagination = buildPaginationMeta({
      requestedPage,
      pageSize,
      totalResults,
      maxReachable: STANDARD_SEARCH_MAX_RESULTS,
    });

    const items: OfficerDirectoryItem[] = rawItems.map((item) => {
      const officerId = extractOfficerIdFromPath(item.links?.self);
      return {
        officerId,
        name: item.title?.trim() || "Unknown officer",
        appointmentCount: item.appointment_count ?? null,
        dateOfBirth: item.date_of_birth ?? null,
        addressSnippet: addressToString(item.address),
        description: item.description?.trim() ?? null,
        appointmentsUrl: officerId
          ? `https://find-and-update.company-information.service.gov.uk/officers/${encodeURIComponent(officerId)}/appointments`
          : null,
        isDemo: false,
      };
    });

    const rateAfter = getRateLimitStatus();

    return {
      ok: true,
      mode: "live",
      searchMode: "officers",
      queryDescription: `Officer search “${q}”`,
      items,
      pagination,
      requestsUsed: Math.max(0, rateAfter.used - rateBefore.used),
      rateLimit: {
        limit: rateAfter.limit,
        windowSeconds: rateAfter.windowSeconds,
        used: rateAfter.used,
        remaining: rateAfter.remaining,
      },
      fetchedAt: now.toISOString(),
      notice: pagination.isCapped
        ? `Companies House returned ${totalResults.toLocaleString("en-GB")} officer matches; pagination is capped at the first ${STANDARD_SEARCH_MAX_RESULTS.toLocaleString("en-GB")} results.`
        : undefined,
    };
  } catch (error) {
    if (error instanceof CompaniesHouseError) {
      return {
        ok: false,
        mode: "live",
        error: error.message,
        detail: error.path,
        status: error.status,
      };
    }
    return {
      ok: false,
      mode: "live",
      error: "Could not complete the Companies House officer search.",
      status: 502,
    };
  }
}
