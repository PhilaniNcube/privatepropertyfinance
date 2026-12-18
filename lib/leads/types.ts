export type FinanceLine =
  | "commercial-mortgages"
  | "bridging-loans"
  | "development-finance"
  | "foreign-national-buy-to-let-mortgages";

export type LeadPriority = "hot" | "warm" | "cold";

export type LeadStatus =
  | "new"
  | "reviewing"
  | "contacted"
  | "qualified"
  | "won"
  | "lost"
  | "suppressed";

export type LeadSource = "demo" | "companies-house";

export type PlaybookId =
  | "development-finance"
  | "foreign-national-btl"
  | "bridging-refinance"
  | "commercial-mortgages"
  | "custom";

export type ScoreBreakdownItem = {
  key: string;
  label: string;
  points: number;
  reason: string;
  tone: "positive" | "neutral" | "negative";
};

export type LeadSignal = {
  key: string;
  label: string;
  detail: string;
  tone: "positive" | "info" | "warning" | "neutral";
};

export type OfficerSummary = {
  id?: string;
  name: string;
  role: string;
  appointedOn?: string | null;
  resignedOn?: string | null;
  dateOfBirth?: { month?: number; year?: number } | null;
  nationality?: string | null;
  countryOfResidence?: string | null;
  occupation?: string | null;
  isNonUk: boolean;
  appointmentCount?: number | null;
  appointmentCountSource?: "companies-house" | "demo";
  active: boolean;
};

export type PscSummary = {
  name: string;
  kind?: string | null;
  countryOfResidence?: string | null;
  nationality?: string | null;
  dateOfBirth?: { month?: number; year?: number } | null;
  identificationSummary?: string | null;
  isNonUk: boolean;
  naturesOfControl?: string[];
  notifiedOn?: string | null;
  ceasedOn?: string | null;
};

export type ChargesFilter = "all" | "outstanding" | "completing-12m";

export type ChargeSummary = {
  id?: string;
  chargeCode?: string | null;
  status: string;
  classification?: string | null;
  createdOn?: string | null;
  deliveredOn?: string | null;
  resolvedOn?: string | null;
  personsEntitled: string[];
  lenderMatch?: string | null;
  amountSecured?: string | null;
  securedDetailsType?: string | null;
  particularsDescription?: string | null;
  particularsFlags?: string[];
  chargeLink?: string | null;
  monthsOld?: number | null;
  estimatedMaturityDate?: string | null;
  exitWindowDate?: string | null;
  isWatchlistMatch: boolean;
  isActive: boolean;
  isInExitWindow: boolean;
  isExitWindowUpcoming: boolean;
  refinanceTermMonths?: number | null;
  refinanceWindowType?: "bridge" | "term-2y" | "term-3y" | "term-5y" | null;
  monthsUntilMaturity?: number | null;
  isCompletingWithin12Months?: boolean;
};

export type ExitWindowSummary = {
  lenderName: string;
  createdOn: string;
  exitWindowDate: string;
  estimatedMaturityDate: string;
  chargeCode?: string | null;
  inWindow: boolean;
  termLabel?: string;
  monthsUntilMaturity?: number | null;
};

export type QualifiedCompany = {
  companyNumber: string;
  companyName: string;
  companyStatus?: string | null;
  companyType?: string | null;
  incorporatedAt?: string | null;
  registeredOffice?: string | null;
  registeredOfficeKey?: string | null;
  sicCodes: string[];
  accountsCategory?: string | null;
  officers: OfficerSummary[];
  pscs: PscSummary[];
  charges: ChargeSummary[];
  nonUkResidency: boolean;
  nonUkCountries: string[];
  serialDeveloper: boolean;
  maxAppointments: number;
  activeChargeCount: number;
  watchlistCharge: ChargeSummary | null;
  estimatedExitWindow: ExitWindowSummary | null;
  sharedOfficeCount?: number;
  source: LeadSource;
  isDemo: boolean;
};

export type LeadCandidate = QualifiedCompany & {
  financeLine: FinanceLine;
  playbook?: PlaybookId;
  score: number;
  priority: LeadPriority;
  breakdown: ScoreBreakdownItem[];
  signals: LeadSignal[];
  sharedOfficeCount: number;
  outreachBrief: string;
};

export type LeadFinderSettings = {
  bridgingLenders: string[];
  bridgeTermMonths: number;
  followUpLeadMonths: number;
};

export type DemoSearchQuery = {
  playbook?: PlaybookId;
  query?: string;
  sicCodes?: string[];
  companyType?: string;
  location?: string;
  incorporatedFrom?: string;
  incorporatedTo?: string;
  limit: number;
};

export type DiscoveryQuerySummary = {
  label: string;
  description: string;
  totalResults?: number;
};

export type DiscoveryResult = {
  ok: true;
  mode: "live" | "demo";
  financeLine: FinanceLine;
  playbook: PlaybookId;
  playbookName: string;
  candidates: LeadCandidate[];
  totalResults: number;
  pagination: PaginationMeta;
  queries: DiscoveryQuerySummary[];
  requestsUsed: number;
  rateLimit: {
    limit: number;
    windowSeconds: number;
    used: number;
    remaining: number;
  };
  fetchedAt: string;
  notice?: string;
};

export type DiscoveryError = {
  ok: false;
  mode: "live" | "demo";
  error: string;
  detail?: string;
};

export type DiscoveryResponse = DiscoveryResult | DiscoveryError;

export type LeadActivity = {
  id: string;
  type: "saved" | "status" | "note";
  text: string;
  at: string;
  by?: string;
};

export type SavedLead = {
  id: number;
  companyNumber: string;
  companyName: string;
  financeLine: FinanceLine;
  status: LeadStatus;
  priority: LeadPriority;
  score: number;
  source: LeadSource;
  companyType?: string | null;
  companyStatus?: string | null;
  incorporatedAt?: string | null;
  accountsCategory?: string | null;
  registeredOffice?: string | null;
  registeredOfficeKey?: string | null;
  sicCodes: string[];
  nonUkResidency: boolean;
  serialDeveloper: boolean;
  chargeMaturityDate?: string | null;
  exitWindowDate?: string | null;
  exitLenderName?: string | null;
  lenderMatches: string[];
  signals: LeadSignal[];
  scoreBreakdown: ScoreBreakdownItem[];
  officers: OfficerSummary[];
  pscs: PscSummary[];
  charges: ChargeSummary[];
  sourceQuery?: Record<string, unknown> | null;
  outreachBrief?: string | null;
  notes?: string | null;
  activities: LeadActivity[];
  lastContactedAt?: string | null;
  updatedAt?: string | null;
  createdAt?: string | null;
};

export type DecisionMakerCompanyRole = {
  role: string;
  appointedOn?: string | null;
  resignedOn?: string | null;
  active: boolean;
  occupation?: string | null;
};

export type DecisionMakerConnectedCompany = {
  companyNumber: string;
  companyName: string;
  companyStatus?: string | null;
  isCurrentLeadCompany: boolean;
  hasActiveRole: boolean;
  roles: DecisionMakerCompanyRole[];
  chargesStatus: "loaded" | "not_checked" | "error";
  chargesError?: string | null;
  totalChargesCount: number | null;
  outstandingChargesCount: number;
  satisfiedChargesCount: number;
  watchlistMatchCount: number;
  charges: ChargeSummary[];
};

export type DecisionMakerSearchCandidate = {
  officerId: string;
  name: string;
  appointmentCount?: number | null;
  dateOfBirth?: { month?: number; year?: number } | null;
  addressSnippet?: string | null;
  description?: string | null;
};

export type DecisionMakerPortfolioSummary = {
  totalAppointments: number;
  totalConnectedCompanies: number;
  activeCompaniesCount: number;
  checkedCompaniesCount: number;
  uncheckedCompaniesCount: number;
  companiesWithOutstandingCharges: number;
  totalOutstandingCharges: number;
  totalSatisfiedCharges: number;
  watchlistMatchesCount: number;
};

export type DecisionMakerPortfolioResponse =
  | {
      ok: true;
      mode: "live" | "demo";
      resolution: "direct" | "matched_by_company" | "ambiguous" | "not_found";
      person: {
        officerId: string | null;
        name: string;
        dateOfBirth?: { month?: number; year?: number } | null;
        appointmentsUrl?: string | null;
      };
      summary: DecisionMakerPortfolioSummary;
      companies: DecisionMakerConnectedCompany[];
      candidates?: DecisionMakerSearchCandidate[];
      requestsUsed: number;
      rateLimit: {
        limit: number;
        windowSeconds: number;
        used: number;
        remaining: number;
      };
      notice?: string;
    }
  | {
      ok: false;
      error: string;
      status?: number;
    };

export type CompanyChargesLookupResponse =
  | {
      ok: true;
      mode: "live" | "demo";
      companyNumber: string;
      totalChargesCount: number;
      outstandingChargesCount: number;
      satisfiedChargesCount: number;
      watchlistMatchCount: number;
      charges: ChargeSummary[];
      requestsUsed: number;
      rateLimit: {
        limit: number;
        windowSeconds: number;
        used: number;
        remaining: number;
      };
    }
  | {
      ok: false;
      error: string;
      status?: number;
    };

export type DirectorsSearchMode = "companies" | "officers";
export type CompanyStatusFilter = "active" | "all";
export type PeopleStatusFilter = "active" | "all";
export type PeopleViewFilter = "all" | "officers" | "pscs";

export type PaginationMeta = {
  page: number;
  pageSize: number;
  totalResults: number;
  reachableResults: number;
  totalPages: number;
  startIndex: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
  isCapped: boolean;
};

export type CompanyDirectoryItem = {
  companyNumber: string;
  companyName: string;
  companyStatus?: string | null;
  companyType?: string | null;
  incorporatedAt?: string | null;
  registeredOffice?: string | null;
  sicCodes: string[];
  officers: OfficerSummary[];
  officersTotalCount: number;
  activeOfficersCount: number;
  resignedOfficersCount: number;
  pscs: PscSummary[];
  pscsTotalCount: number;
  activePscsCount: number;
  ceasedPscsCount: number;
  nonUkResidency: boolean;
  nonUkCountries: string[];
  lookupStatus: "loaded" | "not_found" | "skipped_rate_limit" | "error";
  lookupError?: string | null;
  isDemo: boolean;
};

export type OfficerDirectoryItem = {
  officerId: string | null;
  name: string;
  appointmentCount?: number | null;
  dateOfBirth?: { month?: number; year?: number } | null;
  addressSnippet?: string | null;
  description?: string | null;
  appointmentsUrl?: string | null;
  demoCompanies?: Array<{
    companyNumber: string;
    companyName: string;
    role: string;
  }>;
  isDemo: boolean;
};

export type DirectoryPersonCompanyMatch = {
  companyNumber: string;
  companyName: string;
  companyStatus?: string | null;
  companyType?: string | null;
  roles: string[];
  isPsc: boolean;
  pscKind?: string | null;
  naturesOfControl: string[];
  appointedOn?: string | null;
  resignedOn?: string | null;
  notifiedOn?: string | null;
  ceasedOn?: string | null;
  active: boolean;
  outstandingChargesCount?: number | null;
};

export type DirectoryPersonRow = {
  key: string;
  officerId: string | null;
  name: string;
  isOfficer: boolean;
  isPsc: boolean;
  active: boolean;
  roles: string[];
  pscKind?: string | null;
  naturesOfControl: string[];
  occupation?: string | null;
  dateOfBirth?: { month?: number; year?: number } | null;
  identificationSummary?: string | null;
  countryOfResidence?: string | null;
  nationality?: string | null;
  isNonUk: boolean;
  appointmentCount?: number | null;
  earliestDate?: string | null;
  latestDate?: string | null;
  companies: DirectoryPersonCompanyMatch[];
  primaryCompanyNumber: string;
  primaryCompanyName: string;
  outstandingChargesCount?: number | null;
  isDemo: boolean;
};

export type ScanPaginationMeta = {
  scanOffset: number;
  scannedFrom: number;
  scannedTo: number;
  companiesScanned: number;
  totalCandidateCompanies: number;
  reachableCandidateCompanies: number;
  nextScanOffset: number | null;
  hasPreviousBatch: boolean;
  hasMoreToScan: boolean;
  matchedCount: number;
  isCapped: boolean;
};

export type DirectorsDataSource = "auto" | "index" | "live";

export type DirectorsCompanySearchResult = {
  ok: true;
  mode: "live" | "demo";
  searchMode: "companies";
  queryKind:
    | "company-numbers"
    | "advanced"
    | "company-search"
    | "turso-index"
    | "demo";
  queryDescription: string;
  items: CompanyDirectoryItem[];
  people: DirectoryPersonRow[];
  paginationUnit: "individuals" | "companies" | "scan";
  failedCompanies: Array<{
    companyNumber: string;
    companyName: string;
    reason: string;
  }>;
  pagination: PaginationMeta;
  scan?: ScanPaginationMeta;
  requestsUsed: number;
  rateLimit: {
    limit: number;
    windowSeconds: number;
    used: number;
    remaining: number;
  };
  fetchedAt: string;
  notice?: string;
};

export type DirectorsOfficerSearchResult = {
  ok: true;
  mode: "live" | "demo";
  searchMode: "officers";
  queryDescription: string;
  items: OfficerDirectoryItem[];
  pagination: PaginationMeta;
  requestsUsed: number;
  rateLimit: {
    limit: number;
    windowSeconds: number;
    used: number;
    remaining: number;
  };
  fetchedAt: string;
  notice?: string;
};

export type DirectorsSearchError = {
  ok: false;
  mode: "live" | "demo";
  error: string;
  detail?: string;
  status?: number;
};

export type DirectorsSearchResponse =
  | DirectorsCompanySearchResult
  | DirectorsOfficerSearchResult
  | DirectorsSearchError;
