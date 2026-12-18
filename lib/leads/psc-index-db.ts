import { createClient, type Client } from "@libsql/client";

export type PscSyncRunSummary = {
  id: string;
  scope: string;
  status: string;
  snapshotDate: string | null;
  companiesLoaded: number;
  pscsScanned: number;
  pscsMatched: number;
  rowsUpserted: number;
  rowsUnchanged: number;
  rowsPruned: number;
  lastError: string | null;
  startedAt: string;
  completedAt: string | null;
};

export type PscIndexStatus = {
  available: boolean;
  hasRows: boolean;
  hasFts: boolean;
  hasMortgageIndex: boolean;
  totalPscs: number;
  nonUkPscs: number;
  ukPscs: number;
  propertyPscs: number;
  latestRun: PscSyncRunSummary | null;
};

export type MortgageIndexStatus = {
  available: boolean;
  hasRows: boolean;
  snapshotDate: string | null;
  companiesWithOutstanding: number;
  propertyWithOutstanding: number;
  updatedAt: string | null;
};

type GlobalLibsqlState = {
  clients?: Map<string, Client>;
  schemaReadyUrls?: Set<string>;
  statusCache?: {
    at: number;
    value: PscIndexStatus;
  };
  mortgageStatusCache?: {
    at: number;
    value: MortgageIndexStatus;
  };
};

const globalState = globalThis as unknown as {
  __ppfPscLibsql?: GlobalLibsqlState;
};

function getGlobalState(): GlobalLibsqlState {
  if (!globalState.__ppfPscLibsql) {
    globalState.__ppfPscLibsql = {
      clients: new Map(),
      schemaReadyUrls: new Set(),
    };
  }
  return globalState.__ppfPscLibsql;
}

export function resolveTursoUrl(overrideUrl?: string): string {
  return (
    overrideUrl?.trim() ||
    process.env.TURSO_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    "file:./local.db"
  );
}

export function getTursoClient(overrideUrl?: string): Client {
  const url = resolveTursoUrl(overrideUrl);
  const state = getGlobalState();
  const existing = state.clients?.get(url);
  if (existing) return existing;

  const authToken = overrideUrl
    ? undefined
    : process.env.TURSO_AUTH_TOKEN?.trim() ||
      process.env.DATABASE_AUTH_TOKEN?.trim() ||
      undefined;

  const client = createClient({
    url,
    authToken,
  });

  state.clients?.set(url, client);
  return client;
}

export function closeTursoClient(overrideUrl?: string): void {
  const state = getGlobalState();
  if (!state.clients) return;

  if (overrideUrl) {
    const url = resolveTursoUrl(overrideUrl);
    const client = state.clients.get(url);
    if (client) {
      client.close();
      state.clients.delete(url);
      state.schemaReadyUrls?.delete(url);
    }
    return;
  }

  for (const [url, client] of state.clients.entries()) {
    client.close();
    state.clients.delete(url);
    state.schemaReadyUrls?.delete(url);
  }
}

export function invalidatePscIndexStatusCache(): void {
  const state = getGlobalState();
  state.statusCache = undefined;
  state.mortgageStatusCache = undefined;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS ch_psc_directory (
    id TEXT PRIMARY KEY,
    row_hash TEXT NOT NULL,
    company_number TEXT NOT NULL,
    company_name TEXT,
    company_status TEXT,
    company_type TEXT,
    sic_codes TEXT,
    name TEXT NOT NULL,
    name_normalized TEXT NOT NULL,
    kind TEXT,
    country_of_residence TEXT,
    country_normalized TEXT,
    nationality TEXT,
    nationality_normalized TEXT,
    is_non_uk INTEGER NOT NULL DEFAULT 0,
    dob_month INTEGER,
    dob_year INTEGER,
    natures_of_control TEXT,
    identification_summary TEXT,
    notified_on TEXT,
    is_property_sic INTEGER NOT NULL DEFAULT 0,
    last_seen_run_id TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS ch_psc_dir_country_idx ON ch_psc_directory (country_normalized)`,
  `CREATE INDEX IF NOT EXISTS ch_psc_dir_nationality_idx ON ch_psc_directory (nationality_normalized)`,
  `CREATE INDEX IF NOT EXISTS ch_psc_dir_non_uk_country_idx ON ch_psc_directory (is_non_uk, country_normalized)`,
  `CREATE INDEX IF NOT EXISTS ch_psc_dir_company_num_idx ON ch_psc_directory (company_number)`,
  `CREATE INDEX IF NOT EXISTS ch_psc_dir_company_type_idx ON ch_psc_directory (company_type)`,
  `CREATE INDEX IF NOT EXISTS ch_psc_dir_name_norm_idx ON ch_psc_directory (name_normalized)`,
  `CREATE INDEX IF NOT EXISTS ch_psc_dir_prop_non_uk_idx ON ch_psc_directory (is_property_sic, is_non_uk)`,
  `CREATE INDEX IF NOT EXISTS ch_psc_dir_run_idx ON ch_psc_directory (last_seen_run_id)`,
  `CREATE INDEX IF NOT EXISTS ch_psc_dir_non_uk_status_notified_idx ON ch_psc_directory (is_non_uk, company_status, notified_on DESC)`,
  `CREATE INDEX IF NOT EXISTS ch_psc_dir_country_status_notified_idx ON ch_psc_directory (country_normalized, company_status, notified_on DESC)`,
  `CREATE INDEX IF NOT EXISTS ch_psc_dir_nat_status_notified_idx ON ch_psc_directory (nationality_normalized, company_status, notified_on DESC)`,
  `CREATE INDEX IF NOT EXISTS ch_psc_dir_prop_status_notified_idx ON ch_psc_directory (is_property_sic, company_status, notified_on DESC)`,
  `CREATE INDEX IF NOT EXISTS ch_psc_dir_type_status_notified_idx ON ch_psc_directory (company_type, company_status, notified_on DESC)`,
  `CREATE INDEX IF NOT EXISTS ch_psc_dir_status_notified_idx ON ch_psc_directory (company_status, notified_on DESC)`,
  `CREATE TABLE IF NOT EXISTS ch_sync_runs (
    id TEXT PRIMARY KEY,
    scope TEXT NOT NULL,
    status TEXT NOT NULL,
    snapshot_date TEXT,
    companies_loaded INTEGER NOT NULL DEFAULT 0,
    pscs_scanned INTEGER NOT NULL DEFAULT 0,
    pscs_matched INTEGER NOT NULL DEFAULT 0,
    rows_upserted INTEGER NOT NULL DEFAULT 0,
    rows_unchanged INTEGER NOT NULL DEFAULT 0,
    rows_pruned INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    started_at TEXT NOT NULL,
    completed_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS ch_psc_stats (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    total_pscs INTEGER NOT NULL DEFAULT 0,
    non_uk_pscs INTEGER NOT NULL DEFAULT 0,
    uk_pscs INTEGER NOT NULL DEFAULT 0,
    property_pscs INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ch_company_mortgages (
    company_number TEXT PRIMARY KEY,
    company_name TEXT,
    company_status TEXT,
    company_type TEXT,
    sic_codes TEXT,
    incorporated_on TEXT,
    accounts_category TEXT,
    location TEXT,
    mort_outstanding INTEGER NOT NULL DEFAULT 0,
    mort_charges INTEGER NOT NULL DEFAULT 0,
    mort_part_satisfied INTEGER NOT NULL DEFAULT 0,
    is_property_sic INTEGER NOT NULL DEFAULT 0,
    row_hash TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS ch_mort_prop_status_out_idx ON ch_company_mortgages (is_property_sic, company_status, mort_outstanding DESC)`,
  `CREATE INDEX IF NOT EXISTS ch_mort_status_out_idx ON ch_company_mortgages (company_status, mort_outstanding DESC)`,
  `CREATE INDEX IF NOT EXISTS ch_mort_type_status_out_idx ON ch_company_mortgages (company_type, company_status, mort_outstanding DESC)`,
  `CREATE INDEX IF NOT EXISTS ch_mort_inc_idx ON ch_company_mortgages (incorporated_on)`,
  `CREATE TABLE IF NOT EXISTS ch_mortgage_sync_meta (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    snapshot_date TEXT,
    companies_with_outstanding INTEGER NOT NULL DEFAULT 0,
    property_with_outstanding INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  )`,
];

export async function ensurePscIndexSchema(
  client?: Client,
  cacheKey?: string,
): Promise<void> {
  const targetClient = client ?? getTursoClient();
  const key = cacheKey ?? (client ? undefined : resolveTursoUrl());
  const state = getGlobalState();

  if (key && state.schemaReadyUrls?.has(key)) {
    return;
  }

  await targetClient.batch(SCHEMA_STATEMENTS, "write");

  if (key) {
    state.schemaReadyUrls?.add(key);
  }
}

const STATUS_CACHE_TTL_MS = 300_000;

export type PscIndexStatsSnapshot = {
  totalPscs: number;
  nonUkPscs: number;
  ukPscs: number;
  propertyPscs: number;
  updatedAt: string;
};

export async function refreshPscIndexStats(
  client?: Client,
): Promise<PscIndexStatsSnapshot> {
  const targetClient = client ?? getTursoClient();
  await targetClient.execute(`
    CREATE TABLE IF NOT EXISTS ch_psc_stats (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      total_pscs INTEGER NOT NULL DEFAULT 0,
      non_uk_pscs INTEGER NOT NULL DEFAULT 0,
      uk_pscs INTEGER NOT NULL DEFAULT 0,
      property_pscs INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    )
  `);

  const grouped = await targetClient.execute(`
    SELECT is_property_sic, is_non_uk, COUNT(*) AS cnt
    FROM ch_psc_directory
    GROUP BY is_property_sic, is_non_uk
  `);

  let totalPscs = 0;
  let nonUkPscs = 0;
  let ukPscs = 0;
  let propertyPscs = 0;

  for (const row of grouped.rows) {
    const cnt = Number(row.cnt ?? 0);
    const isProp = Number(row.is_property_sic ?? 0) === 1;
    const isNonUk = Number(row.is_non_uk ?? 0) === 1;
    totalPscs += cnt;
    if (isNonUk) {
      nonUkPscs += cnt;
    } else {
      ukPscs += cnt;
    }
    if (isProp) {
      propertyPscs += cnt;
    }
  }

  const updatedAt = new Date().toISOString();
  await targetClient.execute({
    sql: `INSERT INTO ch_psc_stats (id, total_pscs, non_uk_pscs, uk_pscs, property_pscs, updated_at)
          VALUES (1, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            total_pscs = excluded.total_pscs,
            non_uk_pscs = excluded.non_uk_pscs,
            uk_pscs = excluded.uk_pscs,
            property_pscs = excluded.property_pscs,
            updated_at = excluded.updated_at`,
    args: [totalPscs, nonUkPscs, ukPscs, propertyPscs, updatedAt],
  });

  return {
    totalPscs,
    nonUkPscs,
    ukPscs,
    propertyPscs,
    updatedAt,
  };
}

export async function ensurePscFtsIndex(
  client?: Client,
  options?: { forceRebuild?: boolean },
): Promise<{ created: boolean; rebuilt: boolean }> {
  const targetClient = client ?? getTursoClient();
  const existing = await targetClient.execute(
    `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'ch_psc_fts' LIMIT 1`,
  );
  const alreadyExists = existing.rows.length > 0;

  await targetClient.batch(
    [
      `CREATE VIRTUAL TABLE IF NOT EXISTS ch_psc_fts USING fts5(
        name,
        company_name,
        sic_codes,
        company_number,
        content='ch_psc_directory',
        content_rowid='rowid',
        tokenize='unicode61 remove_diacritics 2'
      )`,
      `CREATE TRIGGER IF NOT EXISTS ch_psc_fts_ai AFTER INSERT ON ch_psc_directory BEGIN
        INSERT INTO ch_psc_fts(rowid, name, company_name, sic_codes, company_number)
        VALUES (new.rowid, new.name, new.company_name, new.sic_codes, new.company_number);
      END`,
      `CREATE TRIGGER IF NOT EXISTS ch_psc_fts_ad AFTER DELETE ON ch_psc_directory BEGIN
        INSERT INTO ch_psc_fts(ch_psc_fts, rowid, name, company_name, sic_codes, company_number)
        VALUES ('delete', old.rowid, old.name, old.company_name, old.sic_codes, old.company_number);
      END`,
      `CREATE TRIGGER IF NOT EXISTS ch_psc_fts_au AFTER UPDATE ON ch_psc_directory BEGIN
        INSERT INTO ch_psc_fts(ch_psc_fts, rowid, name, company_name, sic_codes, company_number)
        VALUES ('delete', old.rowid, old.name, old.company_name, old.sic_codes, old.company_number);
        INSERT INTO ch_psc_fts(rowid, name, company_name, sic_codes, company_number)
        VALUES (new.rowid, new.name, new.company_name, new.sic_codes, new.company_number);
      END`,
    ],
    "write",
  );

  const shouldRebuild = !alreadyExists || Boolean(options?.forceRebuild);
  if (shouldRebuild) {
    await targetClient.execute(
      `INSERT INTO ch_psc_fts(ch_psc_fts) VALUES ('rebuild')`,
    );
    invalidatePscIndexStatusCache();
  }

  return { created: !alreadyExists, rebuilt: shouldRebuild };
}

export async function analyzePscIndex(client?: Client): Promise<void> {
  const targetClient = client ?? getTursoClient();
  await targetClient.execute(`ANALYZE ch_psc_directory`);
}

export async function hasPscFtsIndex(client?: Client): Promise<boolean> {
  const state = getGlobalState();
  if (
    !client &&
    state.statusCache &&
    Date.now() - state.statusCache.at < STATUS_CACHE_TTL_MS
  ) {
    return state.statusCache.value.hasFts;
  }

  const targetClient = client ?? getTursoClient();
  try {
    const res = await targetClient.execute(
      `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'ch_psc_fts' LIMIT 1`,
    );
    return res.rows.length > 0;
  } catch {
    return false;
  }
}

export async function getPscIndexStatus(options?: {
  bypassCache?: boolean;
  includeExactCounts?: boolean;
  client?: Client;
}): Promise<PscIndexStatus> {
  const useDefaultCache = !options?.client && !options?.bypassCache;
  const state = getGlobalState();
  if (
    useDefaultCache &&
    state.statusCache &&
    Date.now() - state.statusCache.at < STATUS_CACHE_TTL_MS &&
    !(
      options?.includeExactCounts &&
      state.statusCache.value.hasRows &&
      state.statusCache.value.totalPscs === 0
    )
  ) {
    return state.statusCache.value;
  }

  const client = options?.client ?? getTursoClient();

  try {
    const tableCheck = await client.execute(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('ch_psc_directory', 'ch_sync_runs', 'ch_psc_stats', 'ch_psc_fts', 'ch_company_mortgages')`,
    );
    const tables = new Set(tableCheck.rows.map((r) => String(r.name)));

    if (!tables.has("ch_psc_directory")) {
      return {
        available: false,
        hasRows: false,
        hasFts: false,
        hasMortgageIndex: tables.has("ch_company_mortgages"),
        totalPscs: 0,
        nonUkPscs: 0,
        ukPscs: 0,
        propertyPscs: 0,
        latestRun: null,
      };
    }

    const hasFts = tables.has("ch_psc_fts");

    const readQueries: string[] = [
      `SELECT 1 AS has_row FROM ch_psc_directory LIMIT 1`,
    ];
    const mortIdx = tables.has("ch_company_mortgages")
      ? readQueries.push(
          `SELECT 1 AS has_row FROM ch_company_mortgages LIMIT 1`,
        ) - 1
      : -1;
    const runsIdx = tables.has("ch_sync_runs")
      ? readQueries.push(`
          SELECT
            id, scope, status, snapshot_date, companies_loaded,
            pscs_scanned, pscs_matched, rows_upserted, rows_unchanged,
            rows_pruned, last_error, started_at, completed_at
          FROM ch_sync_runs
          ORDER BY started_at DESC
          LIMIT 1
        `) - 1
      : -1;
    const statsIdx = tables.has("ch_psc_stats")
      ? readQueries.push(`
          SELECT total_pscs, non_uk_pscs, uk_pscs, property_pscs, updated_at
          FROM ch_psc_stats
          WHERE id = 1
        `) - 1
      : -1;

    const results = await client.batch(readQueries, "read");
    const hasRows = (results[0]?.rows.length ?? 0) > 0;
    const hasMortgageIndex =
      mortIdx >= 0 && (results[mortIdx]?.rows.length ?? 0) > 0;

    let latestRun: PscSyncRunSummary | null = null;
    if (runsIdx >= 0) {
      const row = results[runsIdx]?.rows[0];
      if (row) {
        latestRun = {
          id: String(row.id),
          scope: String(row.scope),
          status: String(row.status),
          snapshotDate: row.snapshot_date ? String(row.snapshot_date) : null,
          companiesLoaded: Number(row.companies_loaded ?? 0),
          pscsScanned: Number(row.pscs_scanned ?? 0),
          pscsMatched: Number(row.pscs_matched ?? 0),
          rowsUpserted: Number(row.rows_upserted ?? 0),
          rowsUnchanged: Number(row.rows_unchanged ?? 0),
          rowsPruned: Number(row.rows_pruned ?? 0),
          lastError: row.last_error ? String(row.last_error) : null,
          startedAt: String(row.started_at),
          completedAt: row.completed_at ? String(row.completed_at) : null,
        };
      }
    }

    const statsRow = statsIdx >= 0 ? results[statsIdx]?.rows[0] : undefined;
    let totalPscs = Number(statsRow?.total_pscs ?? 0);
    let nonUkPscs = Number(statsRow?.non_uk_pscs ?? 0);
    let ukPscs = Number(statsRow?.uk_pscs ?? 0);
    let propertyPscs = Number(statsRow?.property_pscs ?? 0);
    const statsUpdatedAt = statsRow?.updated_at
      ? String(statsRow.updated_at)
      : null;

    const statsStale =
      !statsRow ||
      Boolean(
        latestRun?.completedAt &&
          (!statsUpdatedAt || statsUpdatedAt < latestRun.completedAt),
      );

    if (hasRows && options?.includeExactCounts && statsStale) {
      const refreshed = await refreshPscIndexStats(client);
      totalPscs = refreshed.totalPscs;
      nonUkPscs = refreshed.nonUkPscs;
      ukPscs = refreshed.ukPscs;
      propertyPscs = refreshed.propertyPscs;
    }

    const value: PscIndexStatus = {
      available: true,
      hasRows,
      hasFts,
      hasMortgageIndex,
      totalPscs,
      nonUkPscs,
      ukPscs,
      propertyPscs,
      latestRun,
    };

    if (useDefaultCache) {
      state.statusCache = { at: Date.now(), value };
    }
    return value;
  } catch {
    return {
      available: false,
      hasRows: false,
      hasFts: false,
      hasMortgageIndex: false,
      totalPscs: 0,
      nonUkPscs: 0,
      ukPscs: 0,
      propertyPscs: 0,
      latestRun: null,
    };
  }
}

export async function getMortgageIndexStatus(options?: {
  bypassCache?: boolean;
  client?: Client;
}): Promise<MortgageIndexStatus> {
  const useDefaultCache = !options?.client && !options?.bypassCache;
  const state = getGlobalState();
  if (
    useDefaultCache &&
    state.mortgageStatusCache &&
    Date.now() - state.mortgageStatusCache.at < STATUS_CACHE_TTL_MS
  ) {
    return state.mortgageStatusCache.value;
  }

  const client = options?.client ?? getTursoClient();
  try {
    const tableCheck = await client.execute(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('ch_company_mortgages', 'ch_mortgage_sync_meta')`,
    );
    const tables = new Set(tableCheck.rows.map((r) => String(r.name)));
    if (!tables.has("ch_company_mortgages")) {
      return {
        available: false,
        hasRows: false,
        snapshotDate: null,
        companiesWithOutstanding: 0,
        propertyWithOutstanding: 0,
        updatedAt: null,
      };
    }

    const queries: string[] = [
      `SELECT 1 AS has_row FROM ch_company_mortgages LIMIT 1`,
    ];
    const metaIdx = tables.has("ch_mortgage_sync_meta")
      ? queries.push(
          `SELECT snapshot_date, companies_with_outstanding, property_with_outstanding, updated_at FROM ch_mortgage_sync_meta WHERE id = 1`,
        ) - 1
      : -1;

    const results = await client.batch(queries, "read");
    const hasRows = (results[0]?.rows.length ?? 0) > 0;
    const metaRow = metaIdx >= 0 ? results[metaIdx]?.rows[0] : undefined;

    const value: MortgageIndexStatus = {
      available: true,
      hasRows,
      snapshotDate: metaRow?.snapshot_date ? String(metaRow.snapshot_date) : null,
      companiesWithOutstanding: Number(
        metaRow?.companies_with_outstanding ?? 0,
      ),
      propertyWithOutstanding: Number(metaRow?.property_with_outstanding ?? 0),
      updatedAt: metaRow?.updated_at ? String(metaRow.updated_at) : null,
    };

    if (useDefaultCache) {
      state.mortgageStatusCache = { at: Date.now(), value };
    }
    return value;
  } catch {
    return {
      available: false,
      hasRows: false,
      snapshotDate: null,
      companiesWithOutstanding: 0,
      propertyWithOutstanding: 0,
      updatedAt: null,
    };
  }
}
