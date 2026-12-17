import type {
  AdvancedSearchParams,
  AdvancedSearchResponse,
  ChargesResponse,
  CompanyProfile,
  CompanySearchResponse,
  OfficerAppointmentsResponse,
  OfficerSearchResponse,
  OfficersResponse,
  PscsResponse,
} from "./types";

export const COMPANIES_HOUSE_BASE_URL =
  "https://api.company-information.service.gov.uk";

export const RATE_LIMIT_MAX_REQUESTS = 600;
export const RATE_LIMIT_WINDOW_SECONDS = 5 * 60;
const RATE_LIMIT_WINDOW_MS = RATE_LIMIT_WINDOW_SECONDS * 1000;

type RateState = {
  timestamps: number[];
};

const globalForRate = globalThis as unknown as {
  __ppfChRateState?: RateState;
};

function rateState(): RateState {
  if (!globalForRate.__ppfChRateState) {
    globalForRate.__ppfChRateState = { timestamps: [] };
  }
  return globalForRate.__ppfChRateState;
}

function pruneRateWindow(now: number): void {
  const state = rateState();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  state.timestamps = state.timestamps.filter((timestamp) => timestamp > cutoff);
}

export function getRateLimitStatus(): {
  limit: number;
  windowSeconds: number;
  used: number;
  remaining: number;
  resetsInSeconds: number;
} {
  const now = Date.now();
  pruneRateWindow(now);
  const state = rateState();
  const used = state.timestamps.length;
  const oldest = state.timestamps[0];
  return {
    limit: RATE_LIMIT_MAX_REQUESTS,
    windowSeconds: RATE_LIMIT_WINDOW_SECONDS,
    used,
    remaining: Math.max(0, RATE_LIMIT_MAX_REQUESTS - used),
    resetsInSeconds: oldest
      ? Math.max(1, Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000))
      : 0,
  };
}

export class CompaniesHouseError extends Error {
  status: number;
  path: string;

  constructor(message: string, status: number, path: string) {
    super(message);
    this.name = "CompaniesHouseError";
    this.status = status;
    this.path = path;
  }
}

export function isCompaniesHouseConfigured(): boolean {
  return Boolean(process.env.COMPANIES_HOUSE_API_KEY?.trim());
}

type FetchOptions = {
  allowNotFound?: boolean;
  timeoutMs?: number;
};

async function companiesHouseGet<T>(
  path: string,
  options: FetchOptions = {},
): Promise<T | null> {
  const apiKey = process.env.COMPANIES_HOUSE_API_KEY?.trim();
  if (!apiKey) {
    throw new CompaniesHouseError(
      "COMPANIES_HOUSE_API_KEY is not configured.",
      401,
      path,
    );
  }

  const now = Date.now();
  pruneRateWindow(now);
  const state = rateState();
  if (state.timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    throw new CompaniesHouseError(
      "Companies House rate limit reached (600 requests per 5 minutes). Try again shortly.",
      429,
      path,
    );
  }
  state.timestamps.push(now);

  const url = path.startsWith("http")
    ? path
    : `${COMPANIES_HOUSE_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`,
        Accept: "application/json",
        "User-Agent": "PrivatePropertyFinance-LeadFinder/1.0",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(options.timeoutMs ?? 12_000),
    });
  } catch (error) {
    const message =
      error instanceof Error && error.name === "TimeoutError"
        ? "Companies House request timed out."
        : "Could not reach Companies House.";
    throw new CompaniesHouseError(message, 503, path);
  }

  if (response.status === 404 && options.allowNotFound) {
    return null;
  }

  if (!response.ok) {
    let apiMessage = "";
    try {
      const body = (await response.json()) as { error?: string; errors?: Array<{ error?: string }> };
      apiMessage = body.error ?? body.errors?.[0]?.error ?? "";
    } catch {
      // Ignore non-JSON error bodies.
    }

    const statusMessage =
      response.status === 401
        ? "Companies House rejected the API key."
        : response.status === 429
          ? "Companies House rate limit reached."
          : response.status === 416
            ? "Requested page is beyond Companies House's search pagination limit. Narrow your search criteria."
            : response.status === 404
              ? "Companies House record not found."
              : `Companies House returned HTTP ${response.status}.`;

    throw new CompaniesHouseError(
      apiMessage ? `${statusMessage} ${apiMessage}` : statusMessage,
      response.status,
      path,
    );
  }

  return (await response.json()) as T;
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    const stringValue = String(value).trim();
    if (!stringValue) return;
    search.set(key, stringValue);
  });
  const query = search.toString();
  return query ? `?${query}` : "";
}

export async function advancedSearchCompanies(
  params: AdvancedSearchParams,
): Promise<AdvancedSearchResponse> {
  const companyType = params.company_type?.trim();
  const companyStatus = params.company_status?.trim();
  const isOverseasEntity = companyType === "registered-overseas-entity";
  const wantsActiveOverseas =
    isOverseasEntity &&
    (companyStatus === "active" || companyStatus === "registered");

  const query = buildQuery({
    company_name_includes: params.company_name_includes ?? params.company_name,
    company_number: params.company_number,
    company_status: wantsActiveOverseas ? undefined : companyStatus,
    company_type: companyType,
    sic_codes: params.sic_codes,
    location: params.location,
    incorporated_from: params.incorporated_from,
    incorporated_to: params.incorporated_to,
    start_index: params.start_index,
    size: params.size,
  });

  const result = await companiesHouseGet<AdvancedSearchResponse>(
    `/advanced-search/companies${query}`,
    { allowNotFound: true },
  );
  if (!result) {
    return { items: [], hits: 0, total_results: 0 };
  }

  if (wantsActiveOverseas && result.items?.length) {
    const filteredItems = result.items.filter((item) => {
      const status = (item.company_status ?? "").toLowerCase();
      return !["removed", "dissolved", "closed"].includes(status);
    });
    return {
      ...result,
      items: filteredItems,
    };
  }

  return result;
}

export async function searchCompanies(params: {
  q: string;
  items_per_page?: number;
  start_index?: number;
  restrictions?: string;
}): Promise<CompanySearchResponse> {
  const trimmed = params.q.trim();
  if (!trimmed) {
    return { items: [], total_results: 0 };
  }
  const query = buildQuery({
    q: trimmed,
    items_per_page: params.items_per_page,
    start_index: params.start_index,
    restrictions: params.restrictions,
  });
  const result = await companiesHouseGet<CompanySearchResponse>(
    `/search/companies${query}`,
  );
  return result ?? { items: [], total_results: 0 };
}

export async function getCompanyProfile(
  companyNumber: string,
): Promise<CompanyProfile | null> {
  return companiesHouseGet<CompanyProfile>(
    `/company/${encodeURIComponent(companyNumber)}`,
    { allowNotFound: true },
  );
}

export async function getCompanyOfficers(
  companyNumber: string,
  itemsPerPage = 35,
  startIndex?: number,
): Promise<OfficersResponse | null> {
  return companiesHouseGet<OfficersResponse>(
    `/company/${encodeURIComponent(companyNumber)}/officers${buildQuery({
      items_per_page: itemsPerPage,
      start_index: startIndex,
    })}`,
    { allowNotFound: true },
  );
}

export async function getCompanyPSCs(
  companyNumber: string,
  itemsPerPage = 25,
  startIndex?: number,
): Promise<PscsResponse | null> {
  return companiesHouseGet<PscsResponse>(
    `/company/${encodeURIComponent(companyNumber)}/persons-with-significant-control${buildQuery(
      { items_per_page: itemsPerPage, start_index: startIndex },
    )}`,
    { allowNotFound: true },
  );
}

export async function getCompanyCharges(
  companyNumber: string,
  itemsPerPage = 25,
): Promise<ChargesResponse | null> {
  return companiesHouseGet<ChargesResponse>(
    `/company/${encodeURIComponent(companyNumber)}/charges${buildQuery({
      items_per_page: itemsPerPage,
    })}`,
    { allowNotFound: true },
  );
}

export async function searchOfficers(
  query: string,
  itemsPerPage = 10,
  startIndex?: number,
): Promise<OfficerSearchResponse> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { items: [], total_results: 0 };
  }
  const result = await companiesHouseGet<OfficerSearchResponse>(
    `/search/officers${buildQuery({
      q: trimmed,
      items_per_page: itemsPerPage,
      start_index: startIndex,
    })}`,
  );
  return result ?? { items: [], total_results: 0 };
}

export async function getOfficerAppointments(
  appointmentsPath: string,
  itemsPerPage = 25,
): Promise<OfficerAppointmentsResponse | null> {
  if (!appointmentsPath.startsWith("/officers/")) {
    return null;
  }
  const separator = appointmentsPath.includes("?") ? "&" : "?";
  return companiesHouseGet<OfficerAppointmentsResponse>(
    `${appointmentsPath}${separator}items_per_page=${itemsPerPage}`,
    { allowNotFound: true },
  );
}
