import { createClient, type Client } from "@libsql/client";
import crypto from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { isNonUkLocation, joinAddressParts, normalizePersonName } from "./format";
import {
  ensurePscFtsIndex,
  ensurePscIndexSchema,
  getMortgageIndexStatus,
  getTursoClient,
  invalidatePscIndexStatusCache,
  refreshPscIndexStats,
} from "./psc-index-db";
import { createZipFirstEntryLineIterator, parseCsvLine } from "./zip-stream";

export type PscSyncScope = "property-and-overseas" | "all";

export type PscSyncOptions = {
  scope?: PscSyncScope;
  maxCompanyParts?: number;
  maxPscParts?: number;
  startPscPart?: number;
  uploadConcurrency?: number;
  mortgagesOnly?: boolean;
  forceMortgageSync?: boolean;
  dryRun?: boolean;
  client?: Client;
  onProgress?: (message: string) => void;
};

export type PscSyncResult = {
  runId: string;
  scope: PscSyncScope;
  snapshotDate: string | null;
  companySnapshotDate: string | null;
  companiesLoaded: number;
  pscsScanned: number;
  pscsMatched: number;
  rowsUpserted: number;
  rowsUnchanged: number;
  rowsPruned: number;
  mortgagesUpserted: number;
  mortgagesUnchanged: number;
  mortgagesPruned: number;
  mortgagesSkipped: boolean;
  dryRun: boolean;
};

const CH_DOWNLOAD_BASE = "https://download.companieshouse.gov.uk";
const COMPANY_OUTPUT_PAGE = `${CH_DOWNLOAD_BASE}/en_output.html`;
const PSC_DATA_PAGE = `${CH_DOWNLOAD_BASE}/en_pscdata.html`;

const TURSO_UPSERT_ROWS_PER_STMT = 45;
const TURSO_STMTS_PER_BATCH = 35;
const TURSO_BATCH_TARGET_ROWS =
  TURSO_UPSERT_ROWS_PER_STMT * TURSO_STMTS_PER_BATCH;
const DEFAULT_TURSO_UPLOAD_CONCURRENCY = 3;
const RAW_PSC_CHUNK_SIZE = 4000;
const STAGING_COMPANY_BATCH_SIZE = 5000;
const REMOTE_HASH_PAGE_SIZE = 25000;
const LOOKUP_BATCH_SIZE = 400;

class RetryableHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function collectErrorText(error: unknown, seen = new Set<unknown>()): string {
  if (!error || typeof error !== "object") {
    return String(error ?? "");
  }
  if (seen.has(error)) return "";
  seen.add(error);

  const rec = error as {
    message?: unknown;
    code?: unknown;
    cause?: unknown;
  };
  const parts: string[] = [];
  if (typeof rec.code === "string") parts.push(rec.code);
  if (typeof rec.message === "string") parts.push(rec.message);
  if (rec.cause) parts.push(collectErrorText(rec.cause, seen));
  return parts.join(" ");
}

function isRetryableError(error: unknown): boolean {
  if (error instanceof RetryableHttpError) {
    return error.status === 429 || error.status >= 500;
  }
  const text = collectErrorText(error).toLowerCase();
  return (
    text.includes("econnreset") ||
    text.includes("etimedout") ||
    text.includes("epipe") ||
    text.includes("econnrefused") ||
    text.includes("enotfound") ||
    text.includes("eai_again") ||
    text.includes("econnaborted") ||
    text.includes("und_err_") ||
    text.includes("fetch failed") ||
    text.includes("terminated") ||
    text.includes("socket") ||
    text.includes("premature close") ||
    text.includes("timeout") ||
    text.includes("connect timeout") ||
    text.includes("sqlite_busy") ||
    text.includes("database is locked") ||
    text.includes("database table is locked")
  );
}

async function withRetry<T>(
  label: string,
  fn: () => Promise<T>,
  options: {
    maxAttempts: number;
    baseDelayMs: number;
    onRetry?: (attempt: number, maxAttempts: number, error: unknown, delayMs: number) => void;
  },
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= options.maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt >= options.maxAttempts || !isRetryableError(error)) {
        throw error;
      }
      const delayMs = options.baseDelayMs * Math.pow(2, attempt - 1);
      if (options.onRetry) {
        options.onRetry(attempt, options.maxAttempts, error, delayMs);
      } else {
        console.warn(
          `[Retry ${attempt}/${options.maxAttempts - 1}] ${label} failed (${collectErrorText(error)}); retrying in ${delayMs}ms...`,
        );
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

export async function discoverBulkSnapshotUrls(): Promise<{
  companyUrls: string[];
  pscUrls: string[];
  snapshotDate: string | null;
  companySnapshotDate: string | null;
}> {
  const fetchPage = (url: string, label: string) =>
    withRetry(
      `Fetch ${label}`,
      async () => {
        const res = await fetch(url, {
          headers: { "User-Agent": "PrivatePropertyFinance-LeadFinder/1.0" },
        });
        if (res.status === 429 || res.status >= 500) {
          throw new RetryableHttpError(
            `Failed to fetch ${label} (HTTP ${res.status}).`,
            res.status,
          );
        }
        if (!res.ok) {
          throw new Error(`Failed to fetch ${label} (HTTP ${res.status}).`);
        }
        return res.text();
      },
      { maxAttempts: 4, baseDelayMs: 1500 },
    );

  const [companyHtml, pscHtml] = await Promise.all([
    fetchPage(COMPANY_OUTPUT_PAGE, "Companies House company snapshot index"),
    fetchPage(PSC_DATA_PAGE, "Companies House PSC snapshot index"),
  ]);

  const companyMatches: Array<{ url: string; part: number; date: string }> = [];
  const companyHrefRe =
    /href=["']([^"']*BasicCompanyData-(\d{4}-\d{2}-\d{2})-part(\d+)_\d+\.zip)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = companyHrefRe.exec(companyHtml)) !== null) {
    companyMatches.push({
      url: new URL(m[1], `${CH_DOWNLOAD_BASE}/`).toString(),
      date: m[2],
      part: Number(m[3]),
    });
  }

  if (companyMatches.length === 0) {
    const oneFileRe =
      /href=["']([^"']*BasicCompanyDataAsOneFile-(\d{4}-\d{2}-\d{2})\.zip)["']/i;
    const oneMatch = oneFileRe.exec(companyHtml);
    if (oneMatch) {
      companyMatches.push({
        url: new URL(oneMatch[1], `${CH_DOWNLOAD_BASE}/`).toString(),
        date: oneMatch[2],
        part: 1,
      });
    }
  }

  const dedupedCompany = Array.from(
    new Map(companyMatches.map((item) => [item.url, item])).values(),
  ).sort((a, b) => a.part - b.part);

  const pscMatches: Array<{ url: string; part: number; date: string }> = [];
  const pscPartRe =
    /href=["']([^"']*psc-snapshot-(\d{4}-\d{2}-\d{2})_(\d+)of\d+\.zip)["']/gi;
  while ((m = pscPartRe.exec(pscHtml)) !== null) {
    pscMatches.push({
      url: new URL(m[1], `${CH_DOWNLOAD_BASE}/`).toString(),
      date: m[2],
      part: Number(m[3]),
    });
  }

  if (pscMatches.length === 0) {
    const singlePscRe =
      /href=["']([^"']*persons-with-significant-control-snapshot-(\d{4}-\d{2}-\d{2})\.zip)["']/i;
    const singleMatch = singlePscRe.exec(pscHtml);
    if (singleMatch) {
      pscMatches.push({
        url: new URL(singleMatch[1], `${CH_DOWNLOAD_BASE}/`).toString(),
        date: singleMatch[2],
        part: 1,
      });
    }
  }

  const dedupedPsc = Array.from(
    new Map(pscMatches.map((item) => [item.url, item])).values(),
  ).sort((a, b) => a.part - b.part);

  if (dedupedCompany.length === 0) {
    throw new Error(
      "No BasicCompanyData snapshot links found on Companies House download page.",
    );
  }
  if (dedupedPsc.length === 0) {
    throw new Error(
      "No PSC snapshot links found on Companies House download page.",
    );
  }

  const companySnapshotDate = dedupedCompany[0]?.date ?? null;
  const snapshotDate =
    dedupedPsc[0]?.date ?? companySnapshotDate ?? null;

  return {
    companyUrls: dedupedCompany.map((item) => item.url),
    pscUrls: dedupedPsc.map((item) => item.url),
    snapshotDate,
    companySnapshotDate,
  };
}

const COMPANY_CATEGORY_SLUG_MAP: Record<string, string> = {
  "private limited company": "ltd",
  "public limited company": "plc",
  "limited liability partnership": "llp",
  "registered overseas entity": "registered-overseas-entity",
  "private unlimited company": "private-unlimited-company",
  "limited partnership": "limited-partnership",
  "scottish limited partnership": "scottish-limited-partnership",
};

export function normalizeCompanyCategoryToSlug(category?: string | null): string {
  const trimmed = category?.trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (COMPANY_CATEGORY_SLUG_MAP[lower]) {
    return COMPANY_CATEGORY_SLUG_MAP[lower];
  }
  if (lower.includes("limited by guarantee")) {
    return "private-limited-guarant-nsc";
  }
  if (lower.includes("overseas entity")) {
    return "registered-overseas-entity";
  }
  return lower
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function normalizeCompanyStatus(status?: string | null): string {
  const trimmed = status?.trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (lower === "active" || lower.startsWith("active ")) return "active";
  return lower.replace(/\s+/g, "-");
}

export function parseUkSlashDateToIso(value?: string | null): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function extractSicCode(text?: string | null): string | null {
  if (!text) return null;
  const match = text.match(/^\s*(\d{5})\b/);
  return match ? match[1] : null;
}

export function isPropertyOrDevSic(code: string): boolean {
  return code.startsWith("41") || code.startsWith("68");
}

export function deterministicPscId(input: {
  companyNumber: string;
  kind?: string | null;
  nameNormalized: string;
  dobYear?: number | null;
  dobMonth?: number | null;
  notifiedOn?: string | null;
}): string {
  const raw = [
    input.companyNumber.toUpperCase(),
    input.kind ?? "",
    input.nameNormalized,
    input.dobYear ?? "",
    input.dobMonth ?? "",
    input.notifiedOn ?? "",
  ].join("|");
  return crypto.createHash("sha1").update(raw).digest("hex");
}

export type PscDirectoryRecord = {
  id: string;
  rowHash: string;
  companyNumber: string;
  companyName: string | null;
  companyStatus: string | null;
  companyType: string | null;
  sicCodes: string | null;
  name: string;
  nameNormalized: string;
  kind: string | null;
  countryOfResidence: string | null;
  countryNormalized: string | null;
  nationality: string | null;
  nationalityNormalized: string | null;
  isNonUk: number;
  dobMonth: number | null;
  dobYear: number | null;
  naturesOfControl: string;
  identificationSummary: string | null;
  notifiedOn: string | null;
  isPropertySic: number;
};

export function computePscRowHash(
  record: Omit<PscDirectoryRecord, "rowHash">,
): string {
  const payload = [
    record.companyNumber,
    record.companyName ?? "",
    record.companyStatus ?? "",
    record.companyType ?? "",
    record.sicCodes ?? "",
    record.name,
    record.kind ?? "",
    record.countryNormalized ?? "",
    record.nationalityNormalized ?? "",
    record.isNonUk,
    record.dobMonth ?? "",
    record.dobYear ?? "",
    record.naturesOfControl,
    record.identificationSummary ?? "",
    record.notifiedOn ?? "",
    record.isPropertySic,
  ].join("|");
  return crypto.createHash("sha1").update(payload).digest("hex").slice(0, 16);
}

type RawSnapshotPsc = {
  company_number?: string;
  data?: {
    name?: string;
    kind?: string;
    ceased?: boolean;
    ceased_on?: string;
    country_of_residence?: string;
    nationality?: string;
    notified_on?: string;
    natures_of_control?: string[];
    date_of_birth?: { month?: number; year?: number };
    address?: { country?: string };
    identification?: {
      country_registered?: string;
      legal_authority?: string;
      legal_form?: string;
      place_registered?: string;
      registration_number?: string;
    };
  };
};

function buildIdentificationSummary(
  id?: NonNullable<RawSnapshotPsc["data"]>["identification"],
): string | null {
  if (!id) return null;
  const parts = [
    id.legal_form,
    id.place_registered || id.country_registered,
    id.registration_number ? `Reg. ${id.registration_number}` : null,
  ].filter((part): part is string => Boolean(part && part.trim()));
  return parts.length ? parts.join(" · ") : null;
}

async function downloadZipToTempFile(
  url: string,
  destPath: string,
  log: (message: string) => void,
): Promise<void> {
  await withRetry(
    `Download ${url}`,
    async () => {
      await fs.unlink(destPath).catch(() => {});
      const response = await fetch(url, {
        headers: { "User-Agent": "PrivatePropertyFinance-LeadFinder/1.0" },
      });
      if (response.status === 429 || response.status >= 500) {
        throw new RetryableHttpError(
          `Failed to download ${url} (HTTP ${response.status}).`,
          response.status,
        );
      }
      if (!response.ok || !response.body) {
        throw new Error(
          `Failed to download ${url} (HTTP ${response.status}).`,
        );
      }
      const nodeReadable = Readable.fromWeb(
        response.body as unknown as WebReadableStream<Uint8Array>,
      );
      await pipeline(nodeReadable, createWriteStream(destPath));
    },
    {
      maxAttempts: 5,
      baseDelayMs: 2000,
      onRetry: (attempt, maxAttempts, error, delayMs) => {
        log(
          `Download error for ${url} (attempt ${attempt}/${maxAttempts}): ${collectErrorText(error)}. Retrying in ${delayMs}ms...`,
        );
      },
    },
  );
}

type StagingCompany = {
  companyNumber: string;
  companyName: string;
  companyStatus: string;
  companyType: string;
  sicCodes: string;
  isPropertySic: number;
};

type StagingMortgage = {
  companyNumber: string;
  companyName: string;
  companyStatus: string;
  companyType: string;
  sicCodes: string;
  incorporatedOn: string | null;
  accountsCategory: string | null;
  location: string | null;
  mortOutstanding: number;
  mortCharges: number;
  mortPartSatisfied: number;
  isPropertySic: number;
  rowHash: string;
};

function parseNonNegativeInt(value?: string | null): number {
  const num = Number((value ?? "").trim());
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.floor(num);
}

function normalizeAccountsCategory(value?: string | null): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function computeMortgageRowHash(
  record: Omit<StagingMortgage, "rowHash">,
): string {
  const payload = [
    record.companyNumber,
    record.companyName,
    record.companyStatus,
    record.companyType,
    record.sicCodes,
    record.incorporatedOn ?? "",
    record.accountsCategory ?? "",
    record.location ?? "",
    record.mortOutstanding,
    record.mortCharges,
    record.mortPartSatisfied,
    record.isPropertySic,
  ].join("|");
  return crypto.createHash("sha1").update(payload).digest("hex").slice(0, 16);
}

async function flushStagingMortgages(
  stagingClient: Client,
  rows: StagingMortgage[],
): Promise<void> {
  if (rows.length === 0) return;
  const statements: Array<{
    sql: string;
    args: Array<string | number | null>;
  }> = [];

  for (let i = 0; i < rows.length; i += 70) {
    const chunk = rows.slice(i, i + 70);
    const placeholders = chunk
      .map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .join(", ");
    const args: Array<string | number | null> = [];
    for (const row of chunk) {
      args.push(
        row.companyNumber,
        row.companyName,
        row.companyStatus,
        row.companyType,
        row.sicCodes,
        row.incorporatedOn,
        row.accountsCategory,
        row.location,
        row.mortOutstanding,
        row.mortCharges,
        row.mortPartSatisfied,
        row.isPropertySic,
        row.rowHash,
      );
    }
    statements.push({
      sql: `INSERT OR REPLACE INTO staging_mortgages (
        company_number, company_name, company_status, company_type, sic_codes,
        incorporated_on, accounts_category, location,
        mort_outstanding, mort_charges, mort_part_satisfied, is_property_sic, row_hash
      ) VALUES ${placeholders}`,
      args,
    });
  }

  await stagingClient.batch(statements, "write");
}

async function upsertTursoMortgageBatch(
  tursoClient: Client,
  rows: StagingMortgage[],
  log?: (message: string) => void,
): Promise<void> {
  if (rows.length === 0) return;
  const rowsPerStmt = 60;
  const stmtsPerBatch = 25;
  const batchTarget = rowsPerStmt * stmtsPerBatch;

  for (let batchStart = 0; batchStart < rows.length; batchStart += batchTarget) {
    const batchSlice = rows.slice(batchStart, batchStart + batchTarget);
    const statements: Array<{
      sql: string;
      args: Array<string | number | null>;
    }> = [];

    for (let i = 0; i < batchSlice.length; i += rowsPerStmt) {
      const chunk = batchSlice.slice(i, i + rowsPerStmt);
      const placeholders = chunk
        .map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .join(", ");
      const args: Array<string | number | null> = [];
      for (const row of chunk) {
        args.push(
          row.companyNumber,
          row.companyName,
          row.companyStatus,
          row.companyType,
          row.sicCodes,
          row.incorporatedOn,
          row.accountsCategory,
          row.location,
          row.mortOutstanding,
          row.mortCharges,
          row.mortPartSatisfied,
          row.isPropertySic,
          row.rowHash,
        );
      }
      statements.push({
        sql: `INSERT INTO ch_company_mortgages (
          company_number, company_name, company_status, company_type, sic_codes,
          incorporated_on, accounts_category, location,
          mort_outstanding, mort_charges, mort_part_satisfied, is_property_sic, row_hash
        ) VALUES ${placeholders}
        ON CONFLICT(company_number) DO UPDATE SET
          company_name = excluded.company_name,
          company_status = excluded.company_status,
          company_type = excluded.company_type,
          sic_codes = excluded.sic_codes,
          incorporated_on = excluded.incorporated_on,
          accounts_category = excluded.accounts_category,
          location = excluded.location,
          mort_outstanding = excluded.mort_outstanding,
          mort_charges = excluded.mort_charges,
          mort_part_satisfied = excluded.mort_part_satisfied,
          is_property_sic = excluded.is_property_sic,
          row_hash = excluded.row_hash`,
        args,
      });
    }

    await withRetry(
      `Turso mortgage batch upsert (${batchSlice.length} rows)`,
      () => tursoClient.batch(statements, "write"),
      {
        maxAttempts: 5,
        baseDelayMs: 2000,
        onRetry: log
          ? (attempt, maxAttempts, error, delayMs) => {
              log(
                `[Retry ${attempt}/${maxAttempts - 1}] Turso mortgage batch upsert (${batchSlice.length} rows) failed (${collectErrorText(error)}); retrying in ${delayMs}ms...`,
              );
            }
          : undefined,
      },
    );
  }
}

async function flushStagingCompanies(
  stagingClient: Client,
  rows: StagingCompany[],
): Promise<void> {
  if (rows.length === 0) return;
  const statements: Array<{
    sql: string;
    args: Array<string | number>;
  }> = [];

  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100);
    const placeholders = chunk.map(() => "(?, ?, ?, ?, ?, ?)").join(", ");
    const args: Array<string | number> = [];
    for (const row of chunk) {
      args.push(
        row.companyNumber,
        row.companyName,
        row.companyStatus,
        row.companyType,
        row.sicCodes,
        row.isPropertySic,
      );
    }
    statements.push({
      sql: `INSERT OR REPLACE INTO staging_companies (company_number, company_name, company_status, company_type, sic_codes, is_property_sic) VALUES ${placeholders}`,
      args,
    });
  }

  await stagingClient.batch(statements, "write");
}

async function lookupStagingCompanies(
  stagingClient: Client,
  companyNumbers: string[],
): Promise<Map<string, StagingCompany>> {
  const map = new Map<string, StagingCompany>();
  const unique = Array.from(new Set(companyNumbers));
  for (let i = 0; i < unique.length; i += LOOKUP_BATCH_SIZE) {
    const chunk = unique.slice(i, i + LOOKUP_BATCH_SIZE);
    const placeholders = chunk.map(() => "?").join(", ");
    const res = await stagingClient.execute({
      sql: `SELECT company_number, company_name, company_status, company_type, sic_codes, is_property_sic FROM staging_companies WHERE company_number IN (${placeholders})`,
      args: chunk,
    });
    for (const row of res.rows) {
      const companyNumber = String(row.company_number);
      map.set(companyNumber, {
        companyNumber,
        companyName: String(row.company_name),
        companyStatus: String(row.company_status),
        companyType: String(row.company_type),
        sicCodes: String(row.sic_codes),
        isPropertySic: Number(row.is_property_sic ?? 0),
      });
    }
  }
  return map;
}

async function upsertTursoPscBatch(
  tursoClient: Client,
  rows: PscDirectoryRecord[],
  runId: string,
  log?: (message: string) => void,
): Promise<void> {
  if (rows.length === 0) return;

  for (
    let batchStart = 0;
    batchStart < rows.length;
    batchStart += TURSO_UPSERT_ROWS_PER_STMT * TURSO_STMTS_PER_BATCH
  ) {
    const batchSlice = rows.slice(
      batchStart,
      batchStart + TURSO_UPSERT_ROWS_PER_STMT * TURSO_STMTS_PER_BATCH,
    );
    const statements: Array<{
      sql: string;
      args: Array<string | number | null>;
    }> = [];

    for (let i = 0; i < batchSlice.length; i += TURSO_UPSERT_ROWS_PER_STMT) {
      const chunk = batchSlice.slice(i, i + TURSO_UPSERT_ROWS_PER_STMT);
      const placeholders = chunk
        .map(
          () =>
            "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .join(", ");
      const args: Array<string | number | null> = [];
      for (const row of chunk) {
        args.push(
          row.id,
          row.rowHash,
          row.companyNumber,
          row.companyName,
          row.companyStatus,
          row.companyType,
          row.sicCodes,
          row.name,
          row.nameNormalized,
          row.kind,
          row.countryOfResidence,
          row.countryNormalized,
          row.nationality,
          row.nationalityNormalized,
          row.isNonUk,
          row.dobMonth,
          row.dobYear,
          row.naturesOfControl,
          row.identificationSummary,
          row.notifiedOn,
          row.isPropertySic,
          runId,
        );
      }

      statements.push({
        sql: `INSERT INTO ch_psc_directory (
          id, row_hash, company_number, company_name, company_status, company_type, sic_codes,
          name, name_normalized, kind, country_of_residence, country_normalized,
          nationality, nationality_normalized, is_non_uk, dob_month, dob_year,
          natures_of_control, identification_summary, notified_on, is_property_sic, last_seen_run_id
        ) VALUES ${placeholders}
        ON CONFLICT(id) DO UPDATE SET
          row_hash = excluded.row_hash,
          company_number = excluded.company_number,
          company_name = excluded.company_name,
          company_status = excluded.company_status,
          company_type = excluded.company_type,
          sic_codes = excluded.sic_codes,
          name = excluded.name,
          name_normalized = excluded.name_normalized,
          kind = excluded.kind,
          country_of_residence = excluded.country_of_residence,
          country_normalized = excluded.country_normalized,
          nationality = excluded.nationality,
          nationality_normalized = excluded.nationality_normalized,
          is_non_uk = excluded.is_non_uk,
          dob_month = excluded.dob_month,
          dob_year = excluded.dob_year,
          natures_of_control = excluded.natures_of_control,
          identification_summary = excluded.identification_summary,
          notified_on = excluded.notified_on,
          is_property_sic = excluded.is_property_sic,
          last_seen_run_id = excluded.last_seen_run_id`,
        args,
      });
    }

    await withRetry(
      `Turso batch upsert (${batchSlice.length} rows)`,
      () => tursoClient.batch(statements, "write"),
      {
        maxAttempts: 6,
        baseDelayMs: 2000,
        onRetry: log
          ? (attempt, maxAttempts, error, delayMs) => {
              log(
                `[Retry ${attempt}/${maxAttempts - 1}] Turso batch upsert (${batchSlice.length} rows) failed (${collectErrorText(error)}); retrying in ${delayMs}ms...`,
              );
            }
          : undefined,
      },
    );
  }
}

function clampUploadConcurrency(value?: number): number {
  const envVal = Number(process.env.PSC_UPLOAD_CONCURRENCY);
  const raw =
    value != null && Number.isFinite(value)
      ? value
      : Number.isFinite(envVal) && envVal > 0
        ? envVal
        : DEFAULT_TURSO_UPLOAD_CONCURRENCY;
  return Math.max(1, Math.min(6, Math.floor(raw)));
}

export async function runFullPscSync(
  options: PscSyncOptions = {},
): Promise<PscSyncResult> {
  const scope: PscSyncScope =
    options.scope ??
    (process.env.PSC_SYNC_SCOPE === "all" ? "all" : "property-and-overseas");
  const dryRun = Boolean(options.dryRun);
  const mortgagesOnly = Boolean(options.mortgagesOnly);
  const forceMortgageSync = Boolean(options.forceMortgageSync);
  const log = options.onProgress ?? ((msg: string) => console.log(msg));
  const tursoClient = options.client ?? getTursoClient();

  await ensurePscIndexSchema(tursoClient);
  if (!mortgagesOnly) {
    await ensurePscFtsIndex(tursoClient);
  }

  const runId = `psc-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const startedAt = new Date().toISOString();

  if (!dryRun && !mortgagesOnly) {
    await tursoClient.execute({
      sql: `INSERT INTO ch_sync_runs (id, scope, status, started_at) VALUES (?, ?, 'running', ?)`,
      args: [runId, scope, startedAt],
    });
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ppf-psc-sync-"));
  const stagingPath = path.join(tempDir, "staging.db");
  const stagingClient = createClient({ url: `file:${stagingPath}` });

  const uploadConcurrency = clampUploadConcurrency(options.uploadConcurrency);
  const syncStartMs = Date.now();
  let lastUploadLogCount = 0;

  let snapshotDate: string | null = null;
  let companySnapshotDate: string | null = null;
  let companiesLoaded = 0;
  let pscsScanned = 0;
  let pscsMatched = 0;
  let rowsUpserted = 0;
  let rowsUnchanged = 0;
  let rowsPruned = 0;
  let mortgagesUpserted = 0;
  let mortgagesUnchanged = 0;
  let mortgagesPruned = 0;
  let mortgagesSkipped = false;

  const pendingUpserts: PscDirectoryRecord[] = [];
  const inFlightUploads = new Set<Promise<void>>();
  let firstUploadError: unknown = null;

  const dispatchUpsertBatch = async (batch: PscDirectoryRecord[]) => {
    if (batch.length === 0) return;
    if (firstUploadError) throw firstUploadError;

    while (inFlightUploads.size >= uploadConcurrency) {
      await Promise.race(inFlightUploads);
      if (firstUploadError) throw firstUploadError;
    }

    const promise = (async () => {
      try {
        if (!dryRun) {
          await upsertTursoPscBatch(tursoClient, batch, runId, log);
        }
        rowsUpserted += batch.length;
        if (rowsUpserted - lastUploadLogCount >= 10000) {
          lastUploadLogCount = rowsUpserted;
          const elapsedSec = Math.max(1, (Date.now() - syncStartMs) / 1000);
          const rate = Math.round(rowsUpserted / elapsedSec);
          log(
            `Upload progress: ${rowsUpserted.toLocaleString("en-GB")} rows committed in ${Math.round(elapsedSec)}s (~${rate.toLocaleString("en-GB")} rows/s).`,
          );
        }
      } catch (err) {
        if (!firstUploadError) {
          firstUploadError = err;
        }
      }
    })();

    inFlightUploads.add(promise);
    void promise.finally(() => {
      inFlightUploads.delete(promise);
    });
  };

  const enqueueUpserts = async (rows: PscDirectoryRecord[]) => {
    if (firstUploadError) throw firstUploadError;
    for (const row of rows) {
      pendingUpserts.push(row);
    }
    while (pendingUpserts.length >= TURSO_BATCH_TARGET_ROWS) {
      const batch = pendingUpserts.splice(0, TURSO_BATCH_TARGET_ROWS);
      await dispatchUpsertBatch(batch);
    }
  };

  const flushUpserts = async () => {
    while (pendingUpserts.length > 0 && !firstUploadError) {
      const batch = pendingUpserts.splice(0, TURSO_BATCH_TARGET_ROWS);
      await dispatchUpsertBatch(batch);
    }
    if (inFlightUploads.size > 0) {
      await Promise.all(Array.from(inFlightUploads));
    }
    if (firstUploadError) {
      throw firstUploadError;
    }
  };

  try {
    await stagingClient.execute(`PRAGMA journal_mode = OFF`);
    await stagingClient.execute(`PRAGMA synchronous = OFF`);
    await stagingClient.execute(`PRAGMA temp_store = MEMORY`);
    await stagingClient.batch(
      [
        `CREATE TABLE remote_hashes (id TEXT PRIMARY KEY, row_hash TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0)`,
        `CREATE TABLE seen_ids (id TEXT PRIMARY KEY)`,
        `CREATE TABLE staging_companies (
          company_number TEXT PRIMARY KEY,
          company_name TEXT NOT NULL,
          company_status TEXT NOT NULL,
          company_type TEXT NOT NULL,
          sic_codes TEXT NOT NULL,
          is_property_sic INTEGER NOT NULL DEFAULT 0
        )`,
        `CREATE TABLE staging_mortgages (
          company_number TEXT PRIMARY KEY,
          company_name TEXT NOT NULL,
          company_status TEXT NOT NULL,
          company_type TEXT NOT NULL,
          sic_codes TEXT NOT NULL,
          incorporated_on TEXT,
          accounts_category TEXT,
          location TEXT,
          mort_outstanding INTEGER NOT NULL DEFAULT 0,
          mort_charges INTEGER NOT NULL DEFAULT 0,
          mort_part_satisfied INTEGER NOT NULL DEFAULT 0,
          is_property_sic INTEGER NOT NULL DEFAULT 0,
          row_hash TEXT NOT NULL
        )`,
        `CREATE TABLE remote_mortgage_hashes (
          company_number TEXT PRIMARY KEY,
          row_hash TEXT NOT NULL,
          seen INTEGER NOT NULL DEFAULT 0
        )`,
      ],
      "write",
    );

    const existingMortgageMeta = await getMortgageIndexStatus({
      bypassCache: true,
      client: tursoClient,
    });

    // 1. Snapshot existing (id, row_hash) from Turso into local staging for diffing.
    if (!mortgagesOnly) {
      log("Loading existing index hashes from Turso for diff-sync...");
      let lastId = "";
      let existingTotal = 0;
      while (true) {
        const pageRes = await withRetry(
          "Turso hash pagination read",
          () =>
            tursoClient.execute({
              sql: `SELECT id, row_hash FROM ch_psc_directory WHERE id > ? ORDER BY id ASC LIMIT ${REMOTE_HASH_PAGE_SIZE}`,
              args: [lastId],
            }),
          { maxAttempts: 4, baseDelayMs: 1500 },
        );
        if (pageRes.rows.length === 0) break;

        const insertStmts: Array<{ sql: string; args: Array<string> }> = [];
        for (let i = 0; i < pageRes.rows.length; i += 250) {
          const chunk = pageRes.rows.slice(i, i + 250);
          const placeholders = chunk.map(() => "(?, ?, 0)").join(", ");
          const args: string[] = [];
          for (const row of chunk) {
            args.push(String(row.id), String(row.row_hash));
          }
          insertStmts.push({
            sql: `INSERT INTO remote_hashes (id, row_hash, seen) VALUES ${placeholders}`,
            args,
          });
        }
        await stagingClient.batch(insertStmts, "write");

        existingTotal += pageRes.rows.length;
        lastId = String(pageRes.rows[pageRes.rows.length - 1].id);
        if (pageRes.rows.length < REMOTE_HASH_PAGE_SIZE) break;
      }
      log(`Loaded ${existingTotal.toLocaleString("en-GB")} existing Turso hashes.`);
    }

    // 2. Discover Companies House snapshot URLs.
    log("Discovering latest Companies House bulk snapshot URLs...");
    const discovered = await discoverBulkSnapshotUrls();
    snapshotDate = discovered.snapshotDate;
    companySnapshotDate = discovered.companySnapshotDate;
    const companyUrls = options.maxCompanyParts
      ? discovered.companyUrls.slice(0, options.maxCompanyParts)
      : discovered.companyUrls;
    const totalPscParts = discovered.pscUrls.length;
    const startPartIndex =
      options.startPscPart &&
      Number.isFinite(options.startPscPart) &&
      options.startPscPart > 1
        ? Math.min(Math.floor(options.startPscPart) - 1, totalPscParts)
        : 0;
    const slicedPscUrls = discovered.pscUrls.slice(startPartIndex);
    const pscUrls = options.maxPscParts
      ? slicedPscUrls.slice(0, options.maxPscParts)
      : slicedPscUrls;
    const isPartialPscRun =
      Boolean(options.maxPscParts) || startPartIndex > 0;

    log(
      `Snapshot date ${snapshotDate ?? "unknown"}: ${companyUrls.length} company part(s), ${pscUrls.length} PSC part(s) (starting at PSC part ${startPartIndex + 1}/${totalPscParts}, concurrency=${uploadConcurrency}, batch=${TURSO_BATCH_TARGET_ROWS} rows).`,
    );

    const shouldSyncMortgages =
      !options.maxCompanyParts &&
      (forceMortgageSync ||
        mortgagesOnly ||
        !existingMortgageMeta.hasRows ||
        Boolean(
          companySnapshotDate &&
            companySnapshotDate !== existingMortgageMeta.snapshotDate,
        ));

    // 3. Download and stream Basic Company Data CSVs into local staging SQLite.
    const partZipPath = path.join(tempDir, "current-part.zip");
    for (let idx = 0; idx < companyUrls.length; idx += 1) {
      const url = companyUrls[idx];
      log(`Downloading & streaming company part ${idx + 1}/${companyUrls.length}: ${url}`);
      let headerMap: Record<string, number> | null = null;
      let batch: StagingCompany[] = [];
      let mortgageBatch: StagingMortgage[] = [];

      try {
        await downloadZipToTempFile(url, partZipPath, log);
        const lines = createZipFirstEntryLineIterator(createReadStream(partZipPath));

        for await (const line of lines) {
          if (!line) continue;
          const cols = parseCsvLine(line);
          if (!headerMap) {
            const parsedHeaders: Record<string, number> = {};
            cols.forEach((col, colIdx) => {
              const cleaned = col.replace(/^\uFEFF/, "").trim();
              if (cleaned) {
                parsedHeaders[cleaned] = colIdx;
              }
            });
            if (parsedHeaders["CompanyNumber"] === undefined) {
              throw new Error(
                `BasicCompanyData CSV header is missing "CompanyNumber" column in ${url}. Found headers: ${Object.keys(parsedHeaders).slice(0, 10).join(", ")}`,
              );
            }
            headerMap = parsedHeaders;
            continue;
          }

          const num = (cols[headerMap["CompanyNumber"]] ?? "").trim().toUpperCase();
          if (!num) continue;
          const name = (cols[headerMap["CompanyName"]] ?? "").trim();
          const status = normalizeCompanyStatus(cols[headerMap["CompanyStatus"]]);
          const category = normalizeCompanyCategoryToSlug(
            cols[headerMap["CompanyCategory"]],
          );

          const sics: string[] = [];
          for (const sicCol of [
            "SICCode.SicText_1",
            "SICCode.SicText_2",
            "SICCode.SicText_3",
            "SICCode.SicText_4",
          ]) {
            const code = extractSicCode(cols[headerMap[sicCol]]);
            if (code && !sics.includes(code)) sics.push(code);
          }

          const isProp = sics.some(isPropertyOrDevSic) ? 1 : 0;
          const companyName = name || `Company ${num}`;
          const sicCodesStr = sics.join(",");

          if (!mortgagesOnly) {
            batch.push({
              companyNumber: num,
              companyName,
              companyStatus: status,
              companyType: category,
              sicCodes: sicCodesStr,
              isPropertySic: isProp,
            });
          }

          if (
            shouldSyncMortgages &&
            (status === "active" || status === "registered")
          ) {
            const mortOutstanding = parseNonNegativeInt(
              cols[headerMap["Mortgages.NumMortOutstanding"]],
            );
            if (mortOutstanding > 0) {
              const mortCharges = parseNonNegativeInt(
                cols[headerMap["Mortgages.NumMortCharges"]],
              );
              const mortPartSatisfied = parseNonNegativeInt(
                cols[headerMap["Mortgages.NumMortPartSatisfied"]],
              );
              const incorporatedOn = parseUkSlashDateToIso(
                cols[headerMap["IncorporationDate"]],
              );
              const accountsCategory = normalizeAccountsCategory(
                cols[headerMap["Accounts.AccountCategory"]],
              );
              const location =
                joinAddressParts([
                  cols[headerMap["RegAddress.PostTown"]],
                  cols[headerMap["RegAddress.County"]],
                  cols[headerMap["RegAddress.PostCode"]],
                ]) || null;
              const baseMortgage: Omit<StagingMortgage, "rowHash"> = {
                companyNumber: num,
                companyName,
                companyStatus: status,
                companyType: category,
                sicCodes: sicCodesStr,
                incorporatedOn,
                accountsCategory,
                location,
                mortOutstanding,
                mortCharges,
                mortPartSatisfied,
                isPropertySic: isProp,
              };
              mortgageBatch.push({
                ...baseMortgage,
                rowHash: computeMortgageRowHash(baseMortgage),
              });
            }
          }

          if (batch.length >= STAGING_COMPANY_BATCH_SIZE) {
            await flushStagingCompanies(stagingClient, batch);
            companiesLoaded += batch.length;
            batch = [];
          } else if (mortgagesOnly && !batch.length) {
            companiesLoaded += 1;
          }
          if (mortgageBatch.length >= STAGING_COMPANY_BATCH_SIZE) {
            await flushStagingMortgages(stagingClient, mortgageBatch);
            mortgageBatch = [];
          }
        }

        if (batch.length > 0) {
          await flushStagingCompanies(stagingClient, batch);
          companiesLoaded += batch.length;
        }
        if (mortgageBatch.length > 0) {
          await flushStagingMortgages(stagingClient, mortgageBatch);
        }
      } finally {
        await fs.unlink(partZipPath).catch(() => {});
      }
      log(`Company part ${idx + 1} complete (${companiesLoaded.toLocaleString("en-GB")} total).`);
    }

    // 3b. Diff-sync slim ch_company_mortgages table (only when monthly snapshot changed or forced).
    if (shouldSyncMortgages) {
      log(
        `Syncing ch_company_mortgages (snapshot ${companySnapshotDate ?? "unknown"})...`,
      );
      const indexedCompanies = new Set<string>();
      if (scope !== "all") {
        let lastCompanyNum = "";
        while (true) {
          const res = await withRetry(
            "Turso PSC company_number read",
            () =>
              tursoClient.execute({
                sql: `SELECT company_number FROM ch_psc_directory WHERE company_number > ? ORDER BY company_number ASC LIMIT ${REMOTE_HASH_PAGE_SIZE}`,
                args: [lastCompanyNum],
              }),
            { maxAttempts: 4, baseDelayMs: 1500 },
          );
          if (res.rows.length === 0) break;
          for (const row of res.rows) {
            indexedCompanies.add(String(row.company_number));
          }
          lastCompanyNum = String(res.rows[res.rows.length - 1].company_number);
          if (res.rows.length < REMOTE_HASH_PAGE_SIZE) break;
        }
      }

      let lastMortKey = "";
      let existingMortTotal = 0;
      while (true) {
        const res = await withRetry(
          "Turso mortgage hash pagination read",
          () =>
            tursoClient.execute({
              sql: `SELECT company_number, row_hash FROM ch_company_mortgages WHERE company_number > ? ORDER BY company_number ASC LIMIT ${REMOTE_HASH_PAGE_SIZE}`,
              args: [lastMortKey],
            }),
          { maxAttempts: 4, baseDelayMs: 1500 },
        );
        if (res.rows.length === 0) break;
        const stmts: Array<{ sql: string; args: string[] }> = [];
        for (let i = 0; i < res.rows.length; i += 250) {
          const chunk = res.rows.slice(i, i + 250);
          const placeholders = chunk.map(() => "(?, ?, 0)").join(", ");
          const args: string[] = [];
          for (const row of chunk) {
            args.push(String(row.company_number), String(row.row_hash));
          }
          stmts.push({
            sql: `INSERT INTO remote_mortgage_hashes (company_number, row_hash, seen) VALUES ${placeholders}`,
            args,
          });
        }
        await stagingClient.batch(stmts, "write");
        existingMortTotal += res.rows.length;
        lastMortKey = String(res.rows[res.rows.length - 1].company_number);
        if (res.rows.length < REMOTE_HASH_PAGE_SIZE) break;
      }
      log(
        `Loaded ${existingMortTotal.toLocaleString("en-GB")} existing mortgage hashes.`,
      );

      let companiesWithOutstanding = 0;
      let propertyWithOutstanding = 0;
      let mortOffset = "";
      const mortPageSize = 5000;
      const toUpsertMort: StagingMortgage[] = [];

      while (true) {
        const pageRes = await stagingClient.execute({
          sql: `SELECT
              company_number, company_name, company_status, company_type, sic_codes,
              incorporated_on, accounts_category, location,
              mort_outstanding, mort_charges, mort_part_satisfied, is_property_sic, row_hash
            FROM staging_mortgages
            WHERE company_number > ?
            ORDER BY company_number ASC
            LIMIT ${mortPageSize}`,
          args: [mortOffset],
        });
        if (pageRes.rows.length === 0) break;

        const kept: StagingMortgage[] = [];
        for (const row of pageRes.rows) {
          const companyNumber = String(row.company_number);
          const companyType = String(row.company_type);
          const isPropertySic = Number(row.is_property_sic ?? 0);
          const include =
            scope === "all" ||
            isPropertySic === 1 ||
            companyType === "registered-overseas-entity" ||
            indexedCompanies.has(companyNumber);
          if (!include) continue;

          companiesWithOutstanding += 1;
          if (isPropertySic === 1) propertyWithOutstanding += 1;

          kept.push({
            companyNumber,
            companyName: String(row.company_name),
            companyStatus: String(row.company_status),
            companyType,
            sicCodes: String(row.sic_codes),
            incorporatedOn: row.incorporated_on ? String(row.incorporated_on) : null,
            accountsCategory: row.accounts_category
              ? String(row.accounts_category)
              : null,
            location: row.location ? String(row.location) : null,
            mortOutstanding: Number(row.mort_outstanding ?? 0),
            mortCharges: Number(row.mort_charges ?? 0),
            mortPartSatisfied: Number(row.mort_part_satisfied ?? 0),
            isPropertySic,
            rowHash: String(row.row_hash),
          });
        }

        if (kept.length > 0) {
          const existingHashes = new Map<string, string>();
          for (let i = 0; i < kept.length; i += LOOKUP_BATCH_SIZE) {
            const chunkNums = kept.slice(i, i + LOOKUP_BATCH_SIZE).map((r) => r.companyNumber);
            const placeholders = chunkNums.map(() => "?").join(", ");
            const existingRes = await stagingClient.execute({
              sql: `SELECT company_number, row_hash FROM remote_mortgage_hashes WHERE company_number IN (${placeholders})`,
              args: chunkNums,
            });
            for (const er of existingRes.rows) {
              existingHashes.set(String(er.company_number), String(er.row_hash));
            }
          }

          const markStmts: Array<{ sql: string; args: string[] }> = [];
          for (let i = 0; i < kept.length; i += LOOKUP_BATCH_SIZE) {
            const chunkNums = kept.slice(i, i + LOOKUP_BATCH_SIZE).map((r) => r.companyNumber);
            const placeholders = chunkNums.map(() => "?").join(", ");
            markStmts.push({
              sql: `UPDATE remote_mortgage_hashes SET seen = 1 WHERE company_number IN (${placeholders})`,
              args: chunkNums,
            });
          }
          await stagingClient.batch(markStmts, "write");

          for (const rec of kept) {
            if (existingHashes.get(rec.companyNumber) === rec.rowHash) {
              mortgagesUnchanged += 1;
            } else {
              toUpsertMort.push(rec);
            }
          }

          if (toUpsertMort.length >= 1500) {
            const flushChunk = toUpsertMort.splice(0, toUpsertMort.length);
            if (!dryRun) {
              await upsertTursoMortgageBatch(tursoClient, flushChunk, log);
            }
            mortgagesUpserted += flushChunk.length;
          }
        }

        mortOffset = String(pageRes.rows[pageRes.rows.length - 1].company_number);
        if (pageRes.rows.length < mortPageSize) break;
      }

      if (toUpsertMort.length > 0) {
        if (!dryRun) {
          await upsertTursoMortgageBatch(tursoClient, toUpsertMort, log);
        }
        mortgagesUpserted += toUpsertMort.length;
      }

      if (!dryRun) {
        while (true) {
          const staleMort = await stagingClient.execute(
            `SELECT company_number FROM remote_mortgage_hashes WHERE seen = 0 LIMIT ${LOOKUP_BATCH_SIZE}`,
          );
          if (staleMort.rows.length === 0) break;
          const staleNums = staleMort.rows.map((r) => String(r.company_number));
          const placeholders = staleNums.map(() => "?").join(", ");
          await withRetry(
            `Turso mortgage stale prune (${staleNums.length} rows)`,
            () =>
              tursoClient.execute({
                sql: `DELETE FROM ch_company_mortgages WHERE company_number IN (${placeholders})`,
                args: staleNums,
              }),
            { maxAttempts: 4, baseDelayMs: 1500 },
          );
          await stagingClient.execute({
            sql: `DELETE FROM remote_mortgage_hashes WHERE company_number IN (${placeholders})`,
            args: staleNums,
          });
          mortgagesPruned += staleNums.length;
        }

        await tursoClient.execute({
          sql: `INSERT INTO ch_mortgage_sync_meta (
              id, snapshot_date, companies_with_outstanding, property_with_outstanding, updated_at
            ) VALUES (1, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              snapshot_date = excluded.snapshot_date,
              companies_with_outstanding = excluded.companies_with_outstanding,
              property_with_outstanding = excluded.property_with_outstanding,
              updated_at = excluded.updated_at`,
          args: [
            companySnapshotDate,
            companiesWithOutstanding,
            propertyWithOutstanding,
            new Date().toISOString(),
          ],
        });
        invalidatePscIndexStatusCache();
      }

      log(
        `Mortgage sync complete: total=${companiesWithOutstanding.toLocaleString("en-GB")}, property=${propertyWithOutstanding.toLocaleString("en-GB")}, upserted=${mortgagesUpserted.toLocaleString("en-GB")}, unchanged=${mortgagesUnchanged.toLocaleString("en-GB")}, pruned=${mortgagesPruned.toLocaleString("en-GB")}.`,
      );
    } else {
      mortgagesSkipped = true;
      log(
        options.maxCompanyParts
          ? "Skipping ch_company_mortgages sync (partial --max-company-parts run)."
          : `Skipping ch_company_mortgages sync (BasicCompanyData snapshot ${companySnapshotDate ?? "unknown"} already synced).`,
      );
    }

    if (mortgagesOnly) {
      return {
        runId,
        scope,
        snapshotDate,
        companySnapshotDate,
        companiesLoaded,
        pscsScanned: 0,
        pscsMatched: 0,
        rowsUpserted: 0,
        rowsUnchanged: 0,
        rowsPruned: 0,
        mortgagesUpserted,
        mortgagesUnchanged,
        mortgagesPruned,
        mortgagesSkipped,
        dryRun,
      };
    }

    // 4. Stream PSC snapshots, join company metadata, diff-check, and batch-upsert to Turso.
    const processPscChunk = async (rawBuffer: RawSnapshotPsc[]) => {
      if (rawBuffer.length === 0) return;

      const companyMap = await lookupStagingCompanies(
        stagingClient,
        rawBuffer.map((item) => item.company_number!.trim().toUpperCase()),
      );

      const candidates: PscDirectoryRecord[] = [];
      for (const item of rawBuffer) {
        const companyNumber = item.company_number!.trim().toUpperCase();
        const data = item.data!;
        const company = companyMap.get(companyNumber);

        const location =
          data.country_of_residence ||
          data.nationality ||
          data.address?.country ||
          data.identification?.country_registered ||
          null;
        const isNonUk = isNonUkLocation(location) === true ? 1 : 0;
        const isPropertySic = company?.isPropertySic ?? 0;

        if (scope !== "all" && isNonUk === 0 && isPropertySic === 0) {
          continue;
        }

        const name = data.name!.trim();
        const nameNormalized = normalizePersonName(name) || name.toLowerCase();
        const notifiedOn = parseUkSlashDateToIso(data.notified_on);
        const dobYear = data.date_of_birth?.year ?? null;
        const dobMonth = data.date_of_birth?.month ?? null;
        const kind = data.kind?.trim() || null;

        const id = deterministicPscId({
          companyNumber,
          kind,
          nameNormalized,
          dobYear,
          dobMonth,
          notifiedOn,
        });

        const countryOfResidence = data.country_of_residence?.trim() || null;
        const nationality = data.nationality?.trim() || null;
        const baseRecord: Omit<PscDirectoryRecord, "rowHash"> = {
          id,
          companyNumber,
          companyName: company?.companyName ?? null,
          companyStatus: company?.companyStatus ?? null,
          companyType: company?.companyType ?? null,
          sicCodes: company?.sicCodes ? company.sicCodes : null,
          name,
          nameNormalized,
          kind,
          countryOfResidence,
          countryNormalized: countryOfResidence
            ? countryOfResidence.toLowerCase()
            : null,
          nationality,
          nationalityNormalized: nationality ? nationality.toLowerCase() : null,
          isNonUk,
          dobMonth,
          dobYear,
          naturesOfControl: (data.natures_of_control ?? []).join(","),
          identificationSummary: buildIdentificationSummary(data.identification),
          notifiedOn,
          isPropertySic,
        };

        candidates.push({
          ...baseRecord,
          rowHash: computePscRowHash(baseRecord),
        });
      }

      if (candidates.length === 0) return;

      // Deduplicate within this chunk by id.
      const dedupedCandidates = Array.from(
        new Map(candidates.map((c) => [c.id, c])).values(),
      );

      const candidateIds = dedupedCandidates.map((c) => c.id);
      const alreadySeenThisRun = new Set<string>();
      const existingHashes = new Map<string, string>();

      for (let i = 0; i < candidateIds.length; i += LOOKUP_BATCH_SIZE) {
        const chunkIds = candidateIds.slice(i, i + LOOKUP_BATCH_SIZE);
        const placeholders = chunkIds.map(() => "?").join(", ");

        const [seenRes, remoteRes] = await Promise.all([
          stagingClient.execute({
            sql: `SELECT id FROM seen_ids WHERE id IN (${placeholders})`,
            args: chunkIds,
          }),
          stagingClient.execute({
            sql: `SELECT id, row_hash FROM remote_hashes WHERE id IN (${placeholders})`,
            args: chunkIds,
          }),
        ]);

        for (const row of seenRes.rows) {
          alreadySeenThisRun.add(String(row.id));
        }
        for (const row of remoteRes.rows) {
          existingHashes.set(String(row.id), String(row.row_hash));
        }
      }

      const freshCandidates = dedupedCandidates.filter(
        (c) => !alreadySeenThisRun.has(c.id),
      );
      if (freshCandidates.length === 0) return;

      pscsMatched += freshCandidates.length;

      // Record seen_ids & mark remote_hashes.seen = 1
      const freshIds = freshCandidates.map((c) => c.id);
      const markStmts: Array<{ sql: string; args: string[] }> = [];
      for (let i = 0; i < freshIds.length; i += LOOKUP_BATCH_SIZE) {
        const chunk = freshIds.slice(i, i + LOOKUP_BATCH_SIZE);
        const insertPlaceholders = chunk.map(() => "(?)").join(", ");
        const inPlaceholders = chunk.map(() => "?").join(", ");
        markStmts.push({
          sql: `INSERT OR IGNORE INTO seen_ids (id) VALUES ${insertPlaceholders}`,
          args: chunk,
        });
        markStmts.push({
          sql: `UPDATE remote_hashes SET seen = 1 WHERE id IN (${inPlaceholders})`,
          args: chunk,
        });
      }
      await stagingClient.batch(markStmts, "write");

      const toUpsert: PscDirectoryRecord[] = [];
      for (const candidate of freshCandidates) {
        const prevHash = existingHashes.get(candidate.id);
        if (prevHash === candidate.rowHash) {
          rowsUnchanged += 1;
        } else {
          toUpsert.push(candidate);
        }
      }

      if (toUpsert.length > 0) {
        await enqueueUpserts(toUpsert);
      }
    };

    for (let idx = 0; idx < pscUrls.length; idx += 1) {
      const url = pscUrls[idx];
      const partNumber = startPartIndex + idx + 1;
      log(`Downloading & streaming PSC part ${partNumber}/${totalPscParts}: ${url}`);
      let rawBuffer: RawSnapshotPsc[] = [];

      try {
        await downloadZipToTempFile(url, partZipPath, log);
        const lines = createZipFirstEntryLineIterator(createReadStream(partZipPath));

        for await (const line of lines) {
          const cleanedLine = line.replace(/^\uFEFF/, "").trim();
          if (!cleanedLine) continue;
          pscsScanned += 1;
          let parsed: RawSnapshotPsc;
          try {
            parsed = JSON.parse(cleanedLine) as RawSnapshotPsc;
          } catch {
            continue;
          }

          const companyNumber = parsed.company_number?.trim();
          const data = parsed.data;
          if (!companyNumber || !data || !data.name) continue;
          if (data.ceased || data.ceased_on) continue;
          const kind = data.kind ?? "";
          if (kind.includes("statement") || kind.includes("super-secure")) {
            continue;
          }

          rawBuffer.push(parsed);
          if (rawBuffer.length >= RAW_PSC_CHUNK_SIZE) {
            await processPscChunk(rawBuffer);
            rawBuffer = [];
          }
        }

        if (rawBuffer.length > 0) {
          await processPscChunk(rawBuffer);
        }
        await flushUpserts();
      } finally {
        await fs.unlink(partZipPath).catch(() => {});
      }

      const elapsedSec = Math.max(1, Math.round((Date.now() - syncStartMs) / 1000));
      log(
        `PSC part ${partNumber}/${totalPscParts} complete (${elapsedSec}s elapsed): scanned=${pscsScanned.toLocaleString("en-GB")}, matched=${pscsMatched.toLocaleString("en-GB")}, upserted=${rowsUpserted.toLocaleString("en-GB")}, unchanged=${rowsUnchanged.toLocaleString("en-GB")}.`,
      );
    }

    await flushUpserts();

    // 5. Prune stale rows unless this was a partial (--max-psc-parts / --start-psc-part) or dry-run sync.
    if (!isPartialPscRun && !dryRun) {
      log("Pruning ceased/removed PSC rows from Turso...");
      while (true) {
        const staleRes = await stagingClient.execute(
          `SELECT id FROM remote_hashes WHERE seen = 0 LIMIT ${LOOKUP_BATCH_SIZE}`,
        );
        if (staleRes.rows.length === 0) break;

        const staleIds = staleRes.rows.map((r) => String(r.id));
        const placeholders = staleIds.map(() => "?").join(", ");
        await withRetry(
          `Turso stale row prune (${staleIds.length} rows)`,
          () =>
            tursoClient.execute({
              sql: `DELETE FROM ch_psc_directory WHERE id IN (${placeholders})`,
              args: staleIds,
            }),
          { maxAttempts: 4, baseDelayMs: 1500 },
        );
        await stagingClient.execute({
          sql: `DELETE FROM remote_hashes WHERE id IN (${placeholders})`,
          args: staleIds,
        });
        rowsPruned += staleIds.length;
      }
      log(`Pruned ${rowsPruned.toLocaleString("en-GB")} stale PSC rows.`);
    }

    if (!dryRun) {
      await tursoClient.execute({
        sql: `UPDATE ch_sync_runs SET
          status = 'completed',
          snapshot_date = ?,
          companies_loaded = ?,
          pscs_scanned = ?,
          pscs_matched = ?,
          rows_upserted = ?,
          rows_unchanged = ?,
          rows_pruned = ?,
          completed_at = ?
        WHERE id = ?`,
        args: [
          snapshotDate,
          companiesLoaded,
          pscsScanned,
          pscsMatched,
          rowsUpserted,
          rowsUnchanged,
          rowsPruned,
          new Date().toISOString(),
          runId,
        ],
      });
      await refreshPscIndexStats(tursoClient).catch(() => {});
      invalidatePscIndexStatusCache();
    }

    return {
      runId,
      scope,
      snapshotDate,
      companySnapshotDate,
      companiesLoaded,
      pscsScanned,
      pscsMatched,
      rowsUpserted,
      rowsUnchanged,
      rowsPruned,
      mortgagesUpserted,
      mortgagesUnchanged,
      mortgagesPruned,
      mortgagesSkipped,
      dryRun,
    };
  } catch (error) {
    if (inFlightUploads.size > 0) {
      await Promise.allSettled(Array.from(inFlightUploads));
    }
    const message = error instanceof Error ? error.message : String(error);
    if (!dryRun && !mortgagesOnly) {
      try {
        await tursoClient.execute({
          sql: `UPDATE ch_sync_runs SET
            status = 'failed',
            snapshot_date = ?,
            companies_loaded = ?,
            pscs_scanned = ?,
            pscs_matched = ?,
            rows_upserted = ?,
            rows_unchanged = ?,
            rows_pruned = ?,
            last_error = ?,
            completed_at = ?
          WHERE id = ?`,
          args: [
            snapshotDate,
            companiesLoaded,
            pscsScanned,
            pscsMatched,
            rowsUpserted,
            rowsUnchanged,
            rowsPruned,
            message,
            new Date().toISOString(),
            runId,
          ],
        });
      } catch {
        // Best-effort failure logging.
      }
    }
    throw error;
  } finally {
    stagingClient.close();
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
