import type { Client, InValue } from "@libsql/client";
import type { AdvancedSearchCompanyItem } from "@/lib/companies-house/types";
import { buildPaginationMeta } from "./directors-search";
import { parseSicCodes } from "./playbooks";
import { getTursoClient } from "./psc-index-db";
import type { PaginationMeta } from "./types";

const COUNT_CAP = 10_000;
const LOOKUP_CHUNK_SIZE = 400;

export type MortgageIndexCompanyFilters = {
  query?: string;
  sicCodes?: string;
  companyType?: string;
  location?: string;
  incorporatedFrom?: string;
  incorporatedTo?: string;
  page?: number;
  pageSize?: number;
  startIndex?: number;
  limit?: number;
};

export type MortgageIndexCompanyResult = {
  items: AdvancedSearchCompanyItem[];
  total: number;
  pagination: PaginationMeta;
};

export async function queryMortgageIndexCompanies(
  filters: MortgageIndexCompanyFilters,
  options?: { client?: Client },
): Promise<MortgageIndexCompanyResult> {
  const client = options?.client ?? getTursoClient();
  const limit = Math.max(1, Math.min(50, Math.floor(filters.limit ?? filters.pageSize ?? 5)));
  const page =
    filters.page != null && Number.isFinite(filters.page) && filters.page >= 1
      ? Math.floor(filters.page)
      : 1;
  const requestedStartIndex =
    filters.startIndex != null && Number.isFinite(filters.startIndex) && filters.startIndex >= 0
      ? Math.floor(filters.startIndex)
      : (page - 1) * limit;

  const conditions: string[] = [
    `company_status IN ('active', 'registered')`,
    `mort_outstanding > 0`,
  ];
  const args: InValue[] = [];

  const query = filters.query?.trim();
  if (query) {
    conditions.push(`(LOWER(COALESCE(company_name, '')) LIKE ? OR company_number LIKE ?)`);
    args.push(`%${query.toLowerCase()}%`, `%${query.toUpperCase()}%`);
  }

  const companyType = filters.companyType?.trim();
  if (companyType) {
    conditions.push(`company_type = ?`);
    args.push(companyType);
  }

  const sicCodes = parseSicCodes(filters.sicCodes);
  if (sicCodes.length > 0) {
    if (sicCodes.every((code) => code.startsWith("41") || code.startsWith("68"))) {
      conditions.push(`is_property_sic = 1`);
    }
    const sicClauses = sicCodes.map(
      () => `(',' || COALESCE(sic_codes, '') || ',') LIKE ?`,
    );
    conditions.push(`(${sicClauses.join(" OR ")})`);
    for (const code of sicCodes) {
      args.push(`%,${code},%`);
    }
  }

  const location = filters.location?.trim();
  if (location) {
    conditions.push(`LOWER(COALESCE(location, '')) LIKE ?`);
    args.push(`%${location.toLowerCase()}%`);
  }

  const incorporatedFrom = filters.incorporatedFrom?.trim();
  if (incorporatedFrom) {
    conditions.push(`incorporated_on IS NOT NULL AND incorporated_on >= ?`);
    args.push(incorporatedFrom);
  }

  const incorporatedTo = filters.incorporatedTo?.trim();
  if (incorporatedTo) {
    conditions.push(`incorporated_on IS NOT NULL AND incorporated_on <= ?`);
    args.push(incorporatedTo);
  }

  const whereSql = `WHERE ${conditions.join(" AND ")}`;
  const countSql = `SELECT COUNT(*) AS total FROM (SELECT 1 FROM ch_company_mortgages ${whereSql} LIMIT ${COUNT_CAP + 1})`;
  const rowsSql = `SELECT
      company_number, company_name, company_status, company_type,
      sic_codes, incorporated_on, accounts_category, location,
      mort_outstanding, mort_charges, mort_part_satisfied
    FROM ch_company_mortgages
    ${whereSql}
    ORDER BY mort_outstanding DESC, incorporated_on DESC
    LIMIT ? OFFSET ?`;

  const [countRes, initialRowsRes] = await client.batch(
    [
      { sql: countSql, args },
      { sql: rowsSql, args: [...args, limit, requestedStartIndex] },
    ],
    "read",
  );

  const total = Number(countRes.rows[0]?.total ?? 0);
  const pagination = buildPaginationMeta({
    requestedPage: Math.floor(requestedStartIndex / limit) + 1,
    pageSize: limit,
    totalResults: total,
    maxReachable: COUNT_CAP,
  });

  const rowsRes =
    filters.startIndex != null || pagination.startIndex === requestedStartIndex
      ? initialRowsRes
      : await client.execute({
          sql: rowsSql,
          args: [...args, limit, pagination.startIndex],
        });

  const items: AdvancedSearchCompanyItem[] = rowsRes.rows.map((row) => {
    const sicRaw = row.sic_codes ? String(row.sic_codes) : "";
    const locationStr = row.location ? String(row.location) : undefined;
    return {
      company_number: String(row.company_number),
      company_name: row.company_name ? String(row.company_name) : undefined,
      company_status: row.company_status ? String(row.company_status) : "active",
      company_type: row.company_type ? String(row.company_type) : undefined,
      date_of_creation: row.incorporated_on ? String(row.incorporated_on) : undefined,
      sic_codes: sicRaw ? sicRaw.split(",").filter(Boolean) : [],
      registered_office_address: locationStr
        ? { locality: locationStr }
        : undefined,
    };
  });

  return { items, total, pagination };
}

export async function lookupOutstandingChargesMap(
  companyNumbers: string[],
  options?: { client?: Client },
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  const unique = Array.from(
    new Set(companyNumbers.map((num) => num.trim().toUpperCase()).filter(Boolean)),
  );
  if (unique.length === 0) return result;

  const client = options?.client ?? getTursoClient();
  for (let i = 0; i < unique.length; i += LOOKUP_CHUNK_SIZE) {
    const chunk = unique.slice(i, i + LOOKUP_CHUNK_SIZE);
    const placeholders = chunk.map(() => "?").join(", ");
    const res = await client.execute({
      sql: `SELECT company_number, mort_outstanding
            FROM ch_company_mortgages
            WHERE company_number IN (${placeholders}) AND mort_outstanding > 0`,
      args: chunk,
    });
    for (const row of res.rows) {
      result.set(
        String(row.company_number).toUpperCase(),
        Number(row.mort_outstanding ?? 0),
      );
    }
  }
  return result;
}
