import { daysAgoIso, addMonthsIso, todayIso } from "./format";
import type { ChargesFilter, FinanceLine, PlaybookId } from "./types";

export type LeadDiscoveryFilters = {
  playbook: PlaybookId;
  financeLine?: FinanceLine;
  query?: string;
  sicCodes?: string;
  companyType?: string;
  location?: string;
  incorporatedFrom?: string;
  incorporatedTo?: string;
  chargesFilter?: ChargesFilter;
  limit?: number;
  page?: number;
};

export type PlaybookDefinition = {
  id: Exclude<PlaybookId, "custom">;
  name: string;
  shortName: string;
  financeLine: FinanceLine;
  eyebrow: string;
  summary: string;
  signalTitle: string;
  signalDescription: string;
  apiCapabilities: string[];
  qualificationNote: string;
  outreachAngle: string;
  defaultFilters: {
    query?: string;
    sicCodes?: string;
    companyType?: string;
    location?: string;
    incorporatedFrom?: string;
    incorporatedTo?: string;
    chargesFilter?: ChargesFilter;
    limit: number;
    lookbackDays?: number;
    establishedMonths?: number;
  };
  usesDualSearch?: boolean;
};

export const SIC_LABELS: Record<string, string> = {
  "41100": "Development of building projects",
  "41202": "Construction of domestic buildings",
  "68100": "Buying and selling of own real estate",
  "68209": "Other letting and operating of own or leased real estate",
  "68201": "Renting and operating of Housing Association real estate",
  "68320": "Management of real estate on a fee or contract basis",
};

export function sicLabel(code: string): string {
  return SIC_LABELS[code] ?? `SIC ${code}`;
}

export const TARGET_INDUSTRY_SIC_CODES: readonly string[] =
  Object.keys(SIC_LABELS);

const TARGET_INDUSTRY_SIC_SET = new Set<string>(TARGET_INDUSTRY_SIC_CODES);

export const DIRECTOR_SIC_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  {
    value: "",
    label: `All target industries (${TARGET_INDUSTRY_SIC_CODES.join(", ")})`,
  },
  {
    value: "68100,68209",
    label: "Property SPVs & letting (68100, 68209)",
  },
  {
    value: "41100,41202,68100",
    label: "Development finance (41100, 41202, 68100)",
  },
  {
    value: "41100,41202,68100,68209",
    label: "Core property & development (41100, 41202, 68100, 68209)",
  },
  ...TARGET_INDUSTRY_SIC_CODES.map((code) => ({
    value: code,
    label: `${code} — ${SIC_LABELS[code]}`,
  })),
];

export function resolveDirectorSicCodes(
  raw?: string | null,
  options?: { bypass?: boolean },
): {
  codes: string[];
  ignoredCodes: string[];
  usedDefault: boolean;
  skippedForBypass: boolean;
} {
  const parsed = parseSicCodes(raw);
  if (options?.bypass) {
    return {
      codes: [],
      ignoredCodes: [],
      usedDefault: false,
      skippedForBypass: parsed.length > 0,
    };
  }

  const allowed: string[] = [];
  const ignoredCodes: string[] = [];
  for (const code of parsed) {
    if (TARGET_INDUSTRY_SIC_SET.has(code)) {
      allowed.push(code);
    } else {
      ignoredCodes.push(code);
    }
  }

  if (allowed.length > 0) {
    return {
      codes: allowed,
      ignoredCodes,
      usedDefault: false,
      skippedForBypass: false,
    };
  }

  return {
    codes: [...TARGET_INDUSTRY_SIC_CODES],
    ignoredCodes,
    usedDefault: true,
    skippedForBypass: false,
  };
}

export function normalizeDirectorSicSelection(raw?: string | null): string {
  const allowed = parseSicCodes(raw).filter((code) =>
    TARGET_INDUSTRY_SIC_SET.has(code),
  );
  if (
    allowed.length === 0 ||
    allowed.length === TARGET_INDUSTRY_SIC_CODES.length
  ) {
    return "";
  }

  const normalizedKey = [...allowed].sort().join(",");
  const matchedOption = DIRECTOR_SIC_OPTIONS.find((option) => {
    if (!option.value) return false;
    const optionKey = option.value.split(",").sort().join(",");
    return optionKey === normalizedKey;
  });
  if (matchedOption) {
    return matchedOption.value;
  }

  return allowed.join(",");
}

export const COMPANY_TYPE_OPTIONS = [
  { value: "", label: "Any company type" },
  { value: "ltd", label: "Private limited company" },
  { value: "plc", label: "Public limited company" },
  { value: "llp", label: "Limited liability partnership" },
  { value: "registered-overseas-entity", label: "Registered overseas entity" },
];

export const PLAYBOOKS: PlaybookDefinition[] = [
  {
    id: "development-finance",
    name: "Development Finance",
    shortName: "Development",
    financeLine: "development-finance",
    eyebrow: "New project SPVs",
    summary:
      "Newly incorporated development vehicles and property SPVs that look like the start of a new scheme.",
    signalTitle: "Fresh SPV incorporation",
    signalDescription:
      "Search active companies in development and property SIC codes, then check director appointment history and overseas residency.",
    apiCapabilities: [
      "Advanced search: SIC 41100 / 41202 / 68100",
      "Officers: appointment history",
      "PSCs: residency & ownership",
    ],
    qualificationNote:
      "Requires a recent incorporation and ideally a director with multiple appointments (serial developer) rather than a one-off buyer.",
    outreachAngle:
      "Early-stage development funding: ask about site control, planning status and exit route while the SPV is still being set up.",
    defaultFilters: {
      sicCodes: "41100,41202,68100",
      companyType: "",
      limit: 5,
      lookbackDays: 90,
    },
  },
  {
    id: "foreign-national-btl",
    name: "Foreign National Buy-to-Let",
    shortName: "Foreign National BTL",
    financeLine: "foreign-national-buy-to-let-mortgages",
    eyebrow: "Overseas investors",
    summary:
      "Registered overseas entities and new UK property SPVs whose directors or PSCs show a non-UK country of residence.",
    signalTitle: "Overseas director / PSC residency",
    signalDescription:
      "Advanced search for registered overseas entities plus recent UK property SPVs, qualified with the officers and PSC endpoints.",
    apiCapabilities: [
      "Advanced search: registered-overseas-entity",
      "Advanced search: SIC 68100 / 68209",
      "Officers & PSCs: non-UK residency",
    ],
    qualificationNote:
      "Prioritises non-UK resident directors or PSCs and multi-property/portfolio appointment histories.",
    outreachAngle:
      "Overseas investor buying via a UK SPV: offer a clear route through valuation, overseas income evidence and lender appetite.",
    defaultFilters: {
      sicCodes: "68100,68209",
      companyType: "",
      limit: 5,
      lookbackDays: 180,
    },
    usesDualSearch: true,
  },
  {
    id: "bridging-refinance",
    name: "Bridging & Refinance",
    shortName: "Bridging",
    financeLine: "bridging-loans",
    eyebrow: "Short-term charge maturities",
    summary:
      "Property companies with active charges from bridging lenders, timed to open the exit conversation before the term expires.",
    signalTitle: "Watchlist lender charge + exit window",
    signalDescription:
      "Qualify property companies through the charges endpoint, match persons entitled against your bridging lender watchlist and estimate maturity from the charge date.",
    apiCapabilities: [
      "Charges: persons entitled, created date, status",
      "Watchlist lender matching (editable in Settings)",
      "Estimated exit/maturity window",
    ],
    qualificationNote:
      "Watchlist lender matches with an active charge around 4–12 months old score highest, aligned to a typical 12-month bridge.",
    outreachAngle:
      "Refinance exit: ask when the bridge matures, whether the exit is sale or term finance, and whether they have a term sheet already.",
    defaultFilters: {
      sicCodes: "68100,68209,41100,41202",
      companyType: "",
      chargesFilter: "outstanding",
      limit: 5,
    },
  },
  {
    id: "commercial-mortgages",
    name: "Commercial Mortgages",
    shortName: "Commercial",
    financeLine: "commercial-mortgages",
    eyebrow: "Established property businesses",
    summary:
      "Trading and property companies with a track record and filed accounts, a fit for owner-occupier or investment commercial facilities.",
    signalTitle: "Established company + filed accounts",
    signalDescription:
      "Filter property companies incorporated more than two years ago, then inspect the accounts category and existing charges via profile and charges endpoints.",
    apiCapabilities: [
      "Advanced search: SIC 68100 / 68209",
      "Company profile: accounts category",
      "Charges: existing debt & refinance signal",
    ],
    qualificationNote:
      "Rewards established trading history, SMALL/FULL accounts and active debt; flags dormant accounts and shared formation-agent addresses.",
    outreachAngle:
      "Term mortgage or refinance: ask about the existing facility, upcoming break/expiry dates and whether they are acquiring or refinancing.",
    defaultFilters: {
      sicCodes: "68100,68209",
      companyType: "",
      limit: 5,
      establishedMonths: 24,
    },
  },
];

export const CUSTOM_PLAYBOOK = {
  id: "custom" as const,
  name: "Custom search",
  shortName: "Custom search",
  financeLine: "commercial-mortgages" as FinanceLine,
  eyebrow: "Build your own signal",
  summary:
    "Choose any finance line and combine SIC codes, location, company type and incorporation dates.",
  signalTitle: "Custom Companies House query",
  signalDescription:
    "Advanced search accepts comma-separated SIC codes, so you can combine several property or trading sectors in one call.",
  apiCapabilities: [
    "Advanced search: SIC, location, type, dates",
    "Officers / PSCs / charges qualification",
    "League scoring against your chosen finance line",
  ],
  qualificationNote:
    "Custom searches use the same qualification and scoring engine; choose the finance line that best matches the signal you are hunting.",
  outreachAngle:
    "Use the signal summary below to tailor the opening line to the business type and finance need.",
  defaultFilters: {
    sicCodes: "",
    companyType: "",
    limit: 5,
  },
};

export function isPlaybookId(value: string | undefined | null): value is Exclude<PlaybookId, "custom"> {
  return PLAYBOOKS.some((playbook) => playbook.id === value);
}

export function getPlaybook(id: PlaybookId): PlaybookDefinition | null {
  if (id === "custom") return null;
  return PLAYBOOKS.find((playbook) => playbook.id === id) ?? null;
}

export function getPlaybookForFinanceLine(
  financeLine: FinanceLine,
): PlaybookDefinition {
  return (
    PLAYBOOKS.find((playbook) => playbook.financeLine === financeLine) ??
    PLAYBOOKS[0]
  );
}

export function getPlaybookByNameOrId(
  playbook: PlaybookId,
): PlaybookDefinition | null {
  return getPlaybook(playbook);
}

export function playbookDefaultFilters(
  id: PlaybookId,
  now: Date = new Date(),
): Required<Pick<LeadDiscoveryFilters, "limit">> & LeadDiscoveryFilters {
  const playbook = getPlaybook(id);
  if (!playbook) {
    return {
      playbook: "custom",
      sicCodes: "",
      companyType: "",
      location: "",
      query: "",
      incorporatedFrom: "",
      incorporatedTo: "",
      chargesFilter: "all",
      limit: 5,
    };
  }

  const defaults = playbook.defaultFilters;

  let incorporatedFrom = "";
  let incorporatedTo = "";

  if (defaults.lookbackDays) {
    incorporatedFrom = daysAgoIso(defaults.lookbackDays, now);
  }
  if (defaults.establishedMonths) {
    incorporatedTo = addMonthsIso(todayIso(now), -defaults.establishedMonths);
  }

  return {
    playbook: id,
    query: defaults.query ?? "",
    sicCodes: defaults.sicCodes ?? "",
    companyType: defaults.companyType ?? "",
    location: defaults.location ?? "",
    incorporatedFrom,
    incorporatedTo,
    chargesFilter: defaults.chargesFilter ?? "all",
    limit: defaults.limit,
  };
}

export function parseSicCodes(value?: string | null): string[] {
  if (!value) return [];
  return Array.from(
    new Set(
      value
        .split(/[\s,;]+/)
        .map((code) => code.trim())
        .filter((code) => /^\d{4,5}$/.test(code)),
    ),
  ).slice(0, 20);
}

export function normaliseDateInput(value?: string | null): string {
  if (!value) return "";
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

export function parseLimit(value?: string | null): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 5;
  return Math.min(8, Math.max(3, Math.round(numeric)));
}

export function parsePage(value?: string | null): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 1) return 1;
  return Math.floor(numeric);
}

export function parseChargesFilter(value?: string | null): ChargesFilter {
  if (value === "outstanding" || value === "completing-12m") return value;
  return "all";
}
