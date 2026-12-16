import type { LeadFinderSettings } from "./types";

export const DEFAULT_BRIDGING_LENDERS = [
  "Together",
  "Maslow Capital",
  "Regents Park",
  "Octopus",
  "Castle Trust",
  "United Trust Bank",
  "LendInvest",
  "Pollen Street",
  "Fortwell",
  "MSP Capital",
  "Apex",
  "Cortland",
];

export const DEFAULT_LEAD_SETTINGS: LeadFinderSettings = {
  bridgingLenders: DEFAULT_BRIDGING_LENDERS,
  bridgeTermMonths: 12,
  followUpLeadMonths: 3,
};

function clampNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  const numeric =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(max, Math.max(min, Math.round(numeric)));
}

export function normaliseLeadSettings(input: unknown): LeadFinderSettings {
  if (!input || typeof input !== "object") {
    return {
      ...DEFAULT_LEAD_SETTINGS,
      bridgingLenders: [...DEFAULT_LEAD_SETTINGS.bridgingLenders],
    };
  }

  const record = input as {
    bridgingLenders?: unknown;
    bridgeTermMonths?: unknown;
    followUpLeadMonths?: unknown;
  };

  let lenders: string[] = [];
  if (Array.isArray(record.bridgingLenders)) {
    lenders = record.bridgingLenders
      .map((entry) => {
        if (typeof entry === "string") return entry.trim();
        if (entry && typeof entry === "object" && "name" in entry) {
          const name = (entry as { name?: unknown }).name;
          return typeof name === "string" ? name.trim() : "";
        }
        return "";
      })
      .filter(Boolean);
  }

  if (lenders.length === 0) {
    lenders = [...DEFAULT_BRIDGING_LENDERS];
  }

  const deduped = Array.from(
    new Map(lenders.map((lender) => [lender.toLowerCase(), lender])).values(),
  ).slice(0, 60);

  const bridgeTermMonths = clampNumber(
    record.bridgeTermMonths,
    DEFAULT_LEAD_SETTINGS.bridgeTermMonths,
    1,
    60,
  );
  const followUpLeadMonths = clampNumber(
    record.followUpLeadMonths,
    DEFAULT_LEAD_SETTINGS.followUpLeadMonths,
    0,
    Math.max(0, bridgeTermMonths - 1),
  );

  return {
    bridgingLenders: deduped,
    bridgeTermMonths,
    followUpLeadMonths,
  };
}

export function parseLenderWatchlistText(text: string): string[] {
  let entries = text
    .split(/\r?\n|,/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (entries.length <= 1 && text.includes(";")) {
    entries = text
      .split(";")
      .map((line) => line.trim())
      .filter(Boolean);
  }

  const deduped = Array.from(
    new Map(entries.map((entry) => [entry.toLowerCase(), entry])).values(),
  );

  return deduped
    .map((entry) => entry.slice(0, 120))
    .slice(0, 60);
}
