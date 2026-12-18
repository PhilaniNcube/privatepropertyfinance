import dotenv from "dotenv";
import dns from "node:dns";
import path from "node:path";
import { closeTursoClient } from "../lib/leads/psc-index-db";
import { runFullPscSync, type PscSyncScope } from "../lib/leads/psc-sync";

// Avoid 10s Windows IPv6 connect timeouts against *.turso.io endpoints.
dns.setDefaultResultOrder("ipv4first");

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

function parseArgs(argv: string[]): {
  scope?: PscSyncScope;
  maxCompanyParts?: number;
  maxPscParts?: number;
  startPscPart?: number;
  uploadConcurrency?: number;
  mortgagesOnly: boolean;
  forceMortgageSync: boolean;
  dryRun: boolean;
} {
  let scope: PscSyncScope | undefined;
  let maxCompanyParts: number | undefined;
  let maxPscParts: number | undefined;
  let startPscPart: number | undefined;
  let uploadConcurrency: number | undefined;
  let mortgagesOnly = false;
  let forceMortgageSync = false;
  let dryRun = false;

  for (const arg of argv) {
    if (arg.startsWith("--scope=")) {
      const value = arg.slice("--scope=".length);
      if (value === "all" || value === "property-and-overseas") {
        scope = value;
      }
    } else if (arg.startsWith("--max-company-parts=")) {
      const num = Number(arg.slice("--max-company-parts=".length));
      if (Number.isFinite(num) && num > 0) maxCompanyParts = Math.floor(num);
    } else if (arg.startsWith("--max-psc-parts=")) {
      const num = Number(arg.slice("--max-psc-parts=".length));
      if (Number.isFinite(num) && num > 0) maxPscParts = Math.floor(num);
    } else if (arg.startsWith("--start-psc-part=")) {
      const num = Number(arg.slice("--start-psc-part=".length));
      if (Number.isFinite(num) && num > 0) startPscPart = Math.floor(num);
    } else if (arg.startsWith("--concurrency=")) {
      const num = Number(arg.slice("--concurrency=".length));
      if (Number.isFinite(num) && num > 0) {
        uploadConcurrency = Math.floor(num);
      }
    } else if (arg === "--mortgages-only") {
      mortgagesOnly = true;
    } else if (arg === "--force-mortgages") {
      forceMortgageSync = true;
    } else if (arg === "--dry-run") {
      dryRun = true;
    }
  }

  return {
    scope,
    maxCompanyParts,
    maxPscParts,
    startPscPart,
    uploadConcurrency,
    mortgagesOnly,
    forceMortgageSync,
    dryRun,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  console.log("Starting Companies House → Turso PSC index sync...", args);
  try {
    const result = await runFullPscSync(args);
    console.log("PSC sync completed:", JSON.stringify(result, null, 2));
  } finally {
    closeTursoClient();
  }
}

main().catch((error) => {
  console.error("PSC sync failed:", error);
  closeTursoClient();
  process.exit(1);
});
