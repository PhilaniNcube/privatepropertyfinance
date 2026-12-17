import type { Client, InValue } from "@libsql/client";
import { getRateLimitStatus } from "@/lib/companies-house/client";
import {
  buildPaginationMeta,
  NON_UK_QUERY_TOKENS,
  parseCompanyNumbersInput,
  RESIDENCY_ALIASES,
  UK_CONSTITUENT_TOKENS,
  UK_WIDE_QUERY_TOKENS,
} from "./directors-search";
import { normalizePersonName } from "./format";
import { COMPANY_TYPE_OPTIONS, parseSicCodes } from "./playbooks";
import { getTursoClient } from "./psc-index-db";
import type {
  CompanyStatusFilter,
  DirectoryPersonCompanyMatch,
  DirectoryPersonRow,
  DirectorsCompanySearchResult,
  DirectorsSearchError,
} from "./types";

export type TursoPscSearchFilters = {
  q?: string;
  residency?: string;
  sicCodes?: string;
  companyType?: string;
  status?: CompanyStatusFilter;
  page?: number;
  pageSize?: number;
};

function clampIndexPageSize(size?: number): number {
  if (size === 5 || size === 10 || size === 15 || size === 25 || size === 50) {
    return size;
  }
  return 15;
}

function describeTursoSearch(params: {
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
    parts.push(`SIC ${params.sicCodes.join(", ")}`);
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

export async function searchPscDirectoryInTurso(
  filters: TursoPscSearchFilters,
  options?: {
    client?: Client;
    now?: Date;
  },
): Promise<DirectorsCompanySearchResult | DirectorsSearchError> {
  const now = options?.now ?? new Date();
  const client = options?.client ?? getTursoClient();

  const q = filters.q?.trim() ?? "";
  const residency = filters.residency?.trim() ?? "";
  const sicCodes = parseSicCodes(filters.sicCodes);
  const companyType = filters.companyType?.trim() ?? "";
  const status: CompanyStatusFilter =
    filters.status === "all" ? "all" : "active";
  const pageSize = clampIndexPageSize(filters.pageSize);
  const requestedPage =
    filters.page != null && Number.isFinite(filters.page) && filters.page >= 1
      ? Math.floor(filters.page)
      : 1;
  const explicitNumbers = parseCompanyNumbersInput(q);

  const conditions: string[] = [];
  const args: InValue[] = [];

  if (explicitNumbers?.length) {
    const placeholders = explicitNumbers.map(() => "?").join(", ");
    conditions.push(`company_number IN (${placeholders})`);
    args.push(...explicitNumbers);
  } else if (q) {
    const qLower = `%${q.toLowerCase()}%`;
    const qUpper = `%${q.toUpperCase()}%`;
    const norm = `%${normalizePersonName(q) || q.toLowerCase()}%`;
    conditions.push(
      `(LOWER(COALESCE(company_name, '')) LIKE ? OR company_number LIKE ? OR name_normalized LIKE ?)`,
    );
    args.push(qLower, qUpper, norm);
  }

  if (residency) {
    const lower = residency.toLowerCase();
    if (NON_UK_QUERY_TOKENS.has(lower)) {
      conditions.push(`is_non_uk = 1`);
    } else if (UK_WIDE_QUERY_TOKENS.has(lower)) {
      conditions.push(`is_non_uk = 0`);
    } else if (UK_CONSTITUENT_TOKENS.includes(lower)) {
      const otherTokens = UK_CONSTITUENT_TOKENS.filter((t) => t !== lower);
      const excludeOthers = otherTokens
        .map(
          () =>
            `LOWER(COALESCE(country_normalized, '') || ' ' || COALESCE(nationality_normalized, '')) NOT LIKE ?`,
        )
        .join(" AND ");
      conditions.push(
        `(country_normalized LIKE ? OR nationality_normalized LIKE ? OR (is_non_uk = 0 AND ${excludeOthers}))`,
      );
      args.push(`%${lower}%`, `%${lower}%`);
      for (const other of otherTokens) {
        args.push(`%${other}%`);
      }
    } else {
      const candidates = RESIDENCY_ALIASES[lower] ?? [lower];
      const inPlaceholders = candidates.map(() => "?").join(", ");
      const likeParts = candidates
        .map(
          () =>
            `country_normalized LIKE ? OR nationality_normalized LIKE ? OR LOWER(COALESCE(identification_summary, '')) LIKE ?`,
        )
        .join(" OR ");
      conditions.push(
        `(country_normalized IN (${inPlaceholders}) OR nationality_normalized IN (${inPlaceholders}) OR ${likeParts})`,
      );
      args.push(...candidates, ...candidates);
      for (const candidate of candidates) {
        const pattern = `%${candidate}%`;
        args.push(pattern, pattern, pattern);
      }
    }
  }

  if (sicCodes.length > 0) {
    const sicParts = sicCodes.map(
      () => `(',' || COALESCE(sic_codes, '') || ',') LIKE ?`,
    );
    conditions.push(`(${sicParts.join(" OR ")})`);
    for (const code of sicCodes) {
      args.push(`%,${code},%`);
    }
  }

  if (companyType) {
    conditions.push(`company_type = ?`);
    args.push(companyType);
  }

  if (status === "active") {
    conditions.push(
      `(company_status IS NULL OR company_status = '' OR LOWER(company_status) = 'active')`,
    );
  }

  const whereSql = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  try {
    const countRes = await client.execute({
      sql: `SELECT COUNT(*) AS total FROM ch_psc_directory ${whereSql}`,
      args,
    });
    const totalResults = Number(countRes.rows[0]?.total ?? 0);
    const pagination = buildPaginationMeta({
      requestedPage,
      pageSize,
      totalResults,
    });

    const rowsRes = await client.execute({
      sql: `SELECT
        id, company_number, company_name, company_status, company_type, sic_codes,
        name, kind, country_of_residence, nationality, is_non_uk,
        dob_month, dob_year, natures_of_control, identification_summary, notified_on
      FROM ch_psc_directory
      ${whereSql}
      ORDER BY is_non_uk DESC, notified_on DESC, name ASC
      LIMIT ? OFFSET ?`,
      args: [...args, pagination.pageSize, pagination.startIndex],
    });

    const people: DirectoryPersonRow[] = rowsRes.rows.map((row) => {
      const companyNumber = String(row.company_number);
      const companyName = row.company_name
        ? String(row.company_name)
        : `Company ${companyNumber}`;
      const companyStatus = row.company_status ? String(row.company_status) : null;
      const companyTypeVal = row.company_type ? String(row.company_type) : null;
      const kind = row.kind ? String(row.kind) : null;
      const naturesRaw = row.natures_of_control
        ? String(row.natures_of_control)
        : "";
      const naturesOfControl = naturesRaw
        ? naturesRaw.split(",").filter(Boolean)
        : [];
      const notifiedOn = row.notified_on ? String(row.notified_on) : null;
      const dobYear = row.dob_year != null ? Number(row.dob_year) : null;
      const dobMonth = row.dob_month != null ? Number(row.dob_month) : null;

      const companyMatch: DirectoryPersonCompanyMatch = {
        companyNumber,
        companyName,
        companyStatus,
        companyType: companyTypeVal,
        roles: [],
        isPsc: true,
        pscKind: kind,
        naturesOfControl,
        appointedOn: null,
        resignedOn: null,
        notifiedOn,
        ceasedOn: null,
        active: true,
      };

      return {
        key: String(row.id),
        officerId: null,
        name: String(row.name),
        isOfficer: false,
        isPsc: true,
        active: true,
        roles: [],
        pscKind: kind,
        naturesOfControl,
        occupation: null,
        dateOfBirth:
          dobYear != null
            ? { year: dobYear, ...(dobMonth != null ? { month: dobMonth } : {}) }
            : null,
        identificationSummary: row.identification_summary
          ? String(row.identification_summary)
          : null,
        countryOfResidence: row.country_of_residence
          ? String(row.country_of_residence)
          : null,
        nationality: row.nationality ? String(row.nationality) : null,
        isNonUk: Number(row.is_non_uk ?? 0) === 1,
        appointmentCount: null,
        earliestDate: notifiedOn,
        latestDate: notifiedOn,
        companies: [companyMatch],
        primaryCompanyNumber: companyNumber,
        primaryCompanyName: companyName,
        isDemo: false,
      };
    });

    const rate = getRateLimitStatus();

    return {
      ok: true,
      mode: "live",
      searchMode: "companies",
      queryKind: "turso-index",
      queryDescription: describeTursoSearch({
        q,
        residency,
        sicCodes,
        companyType,
        status,
        companyNumbers: explicitNumbers,
      }),
      items: [],
      people,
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
      notice:
        "Queried local Turso PSC Directory (0 live API calls). Click any individual to fetch live appointed companies & registered charges from Companies House.",
    };
  } catch (error) {
    return {
      ok: false,
      mode: "live",
      error:
        error instanceof Error
          ? error.message
          : "Could not query the Turso PSC directory.",
      status: 500,
    };
  }
}
