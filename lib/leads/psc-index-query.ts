import type { Client, InValue } from "@libsql/client";
import { getRateLimitStatus } from "@/lib/companies-house/client";
import {
  buildPaginationMeta,
  NON_UK_QUERY_TOKENS,
  parseCompanyNumbersInput,
  RESIDENCY_ALIASES,
  UK_WIDE_QUERY_TOKENS,
} from "./directors-search";
import { normalizePersonName } from "./format";
import {
  COMPANY_TYPE_OPTIONS,
  resolveDirectorSicCodes,
  TARGET_INDUSTRY_SIC_CODES,
} from "./playbooks";
import { getTursoClient, hasPscFtsIndex } from "./psc-index-db";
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

const COUNT_CAP = 10_000;

function sanitizeFtsTokens(input: string): string[] {
  const matches = input.normalize("NFKC").match(/[A-Za-z0-9\u00C0-\u024F]+/g);
  return matches ? matches.filter(Boolean) : [];
}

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
  const companyType = filters.companyType?.trim() ?? "";
  const status: CompanyStatusFilter =
    filters.status === "all" ? "all" : "active";
  const pageSize = clampIndexPageSize(filters.pageSize);
  const requestedPage =
    filters.page != null && Number.isFinite(filters.page) && filters.page >= 1
      ? Math.floor(filters.page)
      : 1;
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

  const useFts = await hasPscFtsIndex(options?.client);

  const conditions: string[] = [];
  const args: InValue[] = [];
  const ftsClauses: string[] = [];

  if (explicitNumbers?.length) {
    const placeholders = explicitNumbers.map(() => "?").join(", ");
    conditions.push(`company_number IN (${placeholders})`);
    args.push(...explicitNumbers);
  } else if (q) {
    const ftsTokens = useFts ? sanitizeFtsTokens(q) : [];
    if (useFts && ftsTokens.length > 0) {
      ftsClauses.push(
        `{name company_name company_number}:(${ftsTokens.map((t) => `"${t}"*`).join(" ")})`,
      );
    } else {
      const qLower = `%${q.toLowerCase()}%`;
      const qUpper = `%${q.toUpperCase()}%`;
      const norm = `%${normalizePersonName(q) || q.toLowerCase()}%`;
      conditions.push(
        `(LOWER(COALESCE(company_name, '')) LIKE ? OR company_number LIKE ? OR name_normalized LIKE ?)`,
      );
      args.push(qLower, qUpper, norm);
    }
  }

  if (residency) {
    const lower = residency.toLowerCase();
    if (NON_UK_QUERY_TOKENS.has(lower)) {
      conditions.push(`is_non_uk = 1`);
    } else if (UK_WIDE_QUERY_TOKENS.has(lower)) {
      conditions.push(`is_non_uk = 0`);
    } else {
      const candidates = Array.from(
        new Set(RESIDENCY_ALIASES[lower] ?? [lower]),
      );
      const inPlaceholders = candidates.map(() => "?").join(", ");
      conditions.push(
        `(country_normalized IN (${inPlaceholders}) OR nationality_normalized IN (${inPlaceholders}))`,
      );
      args.push(...candidates, ...candidates);
    }
  }

  if (sicCodes.length > 0) {
    if (
      sicCodes.every((code) => code.startsWith("41") || code.startsWith("68"))
    ) {
      conditions.push(`is_property_sic = 1`);
    }

    const sanitizedCodes = sicCodes
      .map((code) => code.replace(/[^A-Za-z0-9]/g, ""))
      .filter(Boolean);

    if (useFts && sanitizedCodes.length > 0) {
      ftsClauses.push(
        `sic_codes:(${sanitizedCodes.map((code) => `"${code}"`).join(" OR ")})`,
      );
    } else {
      const sicParts = sicCodes.map(
        () => `(',' || COALESCE(sic_codes, '') || ',') LIKE ?`,
      );
      conditions.push(`(${sicParts.join(" OR ")})`);
      for (const code of sicCodes) {
        args.push(`%,${code},%`);
      }
    }
  }

  if (ftsClauses.length > 0) {
    conditions.push(
      `rowid IN (SELECT rowid FROM ch_psc_fts WHERE ch_psc_fts MATCH ?)`,
    );
    args.push(ftsClauses.join(" AND "));
  }

  if (companyType) {
    conditions.push(`company_type = ?`);
    args.push(companyType);
  }

  if (status === "active") {
    conditions.push(`company_status IN ('active', 'registered')`);
  }

  const whereSql = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const requestedStartIndex = (requestedPage - 1) * pageSize;

  const countSql = `SELECT COUNT(*) AS total FROM (SELECT 1 FROM ch_psc_directory ${whereSql} LIMIT ${COUNT_CAP + 1})`;
  const rowsSql = `SELECT
      id, company_number, company_name, company_status, company_type, sic_codes,
      name, kind, country_of_residence, nationality, is_non_uk,
      dob_month, dob_year, natures_of_control, identification_summary, notified_on
    FROM ch_psc_directory
    ${whereSql}
    ORDER BY notified_on DESC
    LIMIT ? OFFSET ?`;

  try {
    const [countRes, initialRowsRes] = await client.batch(
      [
        { sql: countSql, args },
        { sql: rowsSql, args: [...args, pageSize, requestedStartIndex] },
      ],
      "read",
    );
    const totalResults = Number(countRes.rows[0]?.total ?? 0);
    const pagination = buildPaginationMeta({
      requestedPage,
      pageSize,
      totalResults,
      maxReachable: COUNT_CAP,
    });

    const rowsRes =
      pagination.startIndex === requestedStartIndex
        ? initialRowsRes
        : await client.execute({
            sql: rowsSql,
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
    const notices = [
      ...sicNotices,
      "Queried local Turso PSC Directory (0 live API calls). Click any individual to fetch live appointed companies & registered charges from Companies House.",
    ];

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
      notice: notices.join(" "),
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
