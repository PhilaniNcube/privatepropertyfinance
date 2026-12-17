import dotenv from "dotenv";
import dns from "node:dns";
import path from "node:path";
import {
  analyzePscIndex,
  closeTursoClient,
  ensurePscFtsIndex,
  ensurePscIndexSchema,
  getPscIndexStatus,
  getTursoClient,
  refreshPscIndexStats,
} from "../lib/leads/psc-index-db";

// Avoid 10s Windows IPv6 connect timeouts against *.turso.io endpoints.
dns.setDefaultResultOrder("ipv4first");

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function main() {
  const forceRebuildFts = process.argv.includes("--rebuild-fts");
  const client = getTursoClient();
  const startedAt = Date.now();

  const elapsed = () => `${((Date.now() - startedAt) / 1000).toFixed(1)}s`;

  try {
    console.log("1/4 Ensuring composite B-tree indexes on ch_psc_directory...");
    await ensurePscIndexSchema(client);
    console.log(`    Done (${elapsed()} elapsed).`);

    console.log("2/4 Ensuring FTS5 full-text index (ch_psc_fts) + sync triggers...");
    const fts = await ensurePscFtsIndex(client, {
      forceRebuild: forceRebuildFts,
    });
    console.log(
      `    Done: created=${fts.created}, rebuilt=${fts.rebuilt} (${elapsed()} elapsed).`,
    );

    console.log("3/4 Refreshing cached row counts in ch_psc_stats...");
    const stats = await refreshPscIndexStats(client);
    console.log(
      `    Done: total=${stats.totalPscs.toLocaleString("en-GB")}, nonUk=${stats.nonUkPscs.toLocaleString("en-GB")}, uk=${stats.ukPscs.toLocaleString("en-GB")} (${elapsed()} elapsed).`,
    );

    console.log("4/4 Updating SQLite query planner statistics (ANALYZE)...");
    await analyzePscIndex(client);
    console.log(`    Done (${elapsed()} elapsed).`);

    const status = await getPscIndexStatus({ bypassCache: true, client });
    console.log("Optimization complete:", JSON.stringify(status, null, 2));
  } finally {
    closeTursoClient();
  }
}

main().catch((error) => {
  console.error("PSC index optimization failed:", error);
  closeTursoClient();
  process.exit(1);
});
