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
import { lookupOutstandingChargesMap } from "./mortgage-index-query";
import { getMortgageIndexStatus, getTursoClient, hasPscFtsIndex } from "./psc-index-db";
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
  chargesOnly?: boolean;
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
  chargesOnly?: boolean;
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
  if (params.chargesOnly) {
    parts.push("Outstanding charges only");
  }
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
  const chargesOnly = Boolean(filters.chargesOnly);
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

  const [useFts, mortgageStatus] = await Promise.all([
    hasPscFtsIndex(options?.client),
    getMortgageIndexStatus({ client: options?.client }),
  ]);
  const joinMortgages = chargesOnly && mortgageStatus.hasRows;
  const colPrefix = joinMortgages ? "d." : "";
  const extraNotices: string[] = [];
  if (chargesOnly && !mortgageStatus.hasRows) {
    extraNotices.push(
      "Turso mortgage index is not populated yet — run `pnpm sync:psc -- --mortgages-only` to filter directors by outstanding charges.",
    );
  }

  const conditions: string[] = [];
  const args: InValue[] = [];
  const ftsClauses: string[] = [];

  if (explicitNumbers?.length) {
    const placeholders = explicitNumbers.map(() => "?").join(", ");
    conditions.push(`${colPrefix}company_number IN (${placeholders})`);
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
        `(LOWER(COALESCE(${colPrefix}company_name, '')) LIKE ? OR ${colPrefix}company_number LIKE ? OR ${colPrefix}name_normalized LIKE ?)`,
      );
      args.push(qLower, qUpper, norm);
    }
  }

  if (residency) {
    const lower = residency.toLowerCase();
    if (NON_UK_QUERY_TOKENS.has(lower)) {
      conditions.push(`${colPrefix}is_non_uk = 1`);
    } else if (UK_WIDE_QUERY_TOKENS.has(lower)) {
      conditions.push(`${colPrefix}is_non_uk = 0`);
    } else {
      const candidates = Array.from(
        new Set(RESIDENCY_ALIASES[lower] ?? [lower]),
      );
      const inPlaceholders = candidates.map(() => "?").join(", ");
      conditions.push(
        `(${colPrefix}country_normalized IN (${inPlaceholders}) OR ${colPrefix}nationality_normalized IN (${inPlaceholders}))`,
      );
      args.push(...candidates, ...candidates);
    }
  }

  if (sicCodes.length > 0) {
    if (
      sicCodes.every((code) => code.startsWith("41") || code.startsWith("68"))
    ) {
      conditions.push(`${colPrefix}is_property_sic = 1`);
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
        () => `(',' || COALESCE(${colPrefix}sic_codes, '') || ',') LIKE ?`,
      );
      conditions.push(`(${sicParts.join(" OR ")})`);
      for (const code of sicCodes) {
        args.push(`%,${code},%`);
      }
    }
  }

  if (ftsClauses.length > 0) {
    conditions.push(
      `${colPrefix}rowid IN (SELECT rowid FROM ch_psc_fts WHERE ch_psc_fts MATCH ?)`,
    );
    args.push(ftsClauses.join(" AND "));
  }

  if (companyType) {
    conditions.push(`${colPrefix}company_type = ?`);
    args.push(companyType);
  }

  if (status === "active") {
    conditions.push(`${colPrefix}company_status IN ('active', 'registered')`);
  }

  const fromSql = joinMortgages
    ? `ch_psc_directory d INNER JOIN ch_company_mortgages m ON m.company_number = d.company_number AND m.mort_outstanding > 0`
    : `ch_psc_directory`;
  const whereSql = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const requestedStartIndex = (requestedPage - 1) * pageSize;

  const countSql = `SELECT COUNT(*) AS total FROM (SELECT 1 FROM ${fromSql} ${whereSql} LIMIT ${COUNT_CAP + 1})`;
  const rowsSql = joinMortgages
    ? `SELECT
        d.id, d.company_number, d.company_name, d.company_status, d.company_type, d.sic_codes,
        d.name, d.kind, d.country_of_residence, d.nationality, d.is_non_uk,
        d.dob_month, d.dob_year, d.natures_of_control, d.identification_summary, d.notified_on,
        m.mort_outstanding AS mort_outstanding
      FROM ${fromSql}
      ${whereSql}
      ORDER BY m.mort_outstanding DESC, d.notified_on DESC
      LIMIT ? OFFSET ?`
    : `SELECT
        id, company_number, company_name, company_status, company_type, sic_codes,
        name, kind, country_of_residence, nationality, is_non_uk,
        dob_month, dob_year, natures_of_control, identification_summary, notified_on,
        NULL AS mort_outstanding
      FROM ${fromSql}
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

    const chargesMap =
      !joinMortgages && mortgageStatus.hasRows && rowsRes.rows.length > 0
        ? await lookupOutstandingChargesMap(
            rowsRes.rows.map((r) => String(r.company_number)),
            { client },
          )
        : new Map<string, number>();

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
      const outstandingChargesCount = joinMortgages
        ? Number(row.mort_outstanding ?? 0)
        : (chargesMap.get(companyNumber.toUpperCase()) ?? null);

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
        outstandingChargesCount,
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
        outstandingChargesCount,
        isDemo: false,
      };
    });

    const rate = getRateLimitStatus();
    const notices = [
      ...sicNotices,
      ...extraNotices,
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
        chargesOnly: joinMortgages,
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
