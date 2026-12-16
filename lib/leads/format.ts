import type { FinanceLine, LeadPriority, LeadStatus, OfficerSummary } from "./types";

const UK_LOCATION_TOKENS = [
  "united kingdom",
  "uk",
  "england",
  "wales",
  "scotland",
  "northern ireland",
  "great britain",
  "gb",
  "gbr",
];

export function parseDateOnly(value?: string | null): Date | null {
  if (!value) return null;
  const normalised = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T00:00:00.000Z`
    : value;
  const parsed = new Date(normalised);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function daysAgoIso(days: number, now: Date = new Date()): string {
  const date = new Date(now.getTime());
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

export function daysFromNowIso(days: number, now: Date = new Date()): string {
  return daysAgoIso(-days, now);
}

export function addMonthsIso(iso: string, months: number): string {
  const date = parseDateOnly(iso);
  if (!date) return iso;
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString().slice(0, 10);
}

export function addMonthsFromNowIso(months: number, now: Date = new Date()): string {
  const iso = now.toISOString().slice(0, 10);
  return addMonthsIso(iso, months);
}

export function monthsBetweenIso(fromIso: string, toIso: string): number {
  const from = parseDateOnly(fromIso);
  const to = parseDateOnly(toIso);
  if (!from || !to) return 0;
  const days = (to.getTime() - from.getTime()) / 86_400_000;
  return Math.max(0, Math.floor(days / 30.4375));
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const from = parseDateOnly(fromIso);
  const to = parseDateOnly(toIso);
  if (!from || !to) return 0;
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function formatDateUk(value?: string | null): string {
  const date = parseDateOnly(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatDateTimeUk(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  }).format(date);
}

export function formatRelativeAge(isoDate?: string | null, now: Date = new Date()): string {
  const date = parseDateOnly(isoDate);
  if (!date) return "Unknown age";
  const days = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 86_400_000));
  if (days === 0) return "Incorporated today";
  if (days === 1) return "1 day old";
  if (days < 45) return `${days} days old`;
  const months = Math.floor(days / 30.4375);
  if (months < 24) return `${months} month${months === 1 ? "" : "s"} old`;
  const years = Math.floor(days / 365.25);
  return `${years} year${years === 1 ? "" : "s"} old`;
}

export function isUkLocation(value?: string | null): boolean {
  if (!value?.trim()) return false;
  const normalised = value.trim().toLowerCase();
  return UK_LOCATION_TOKENS.some(
    (token) => normalised === token || normalised.includes(token),
  );
}

export function isNonUkLocation(value?: string | null): boolean | null {
  if (!value?.trim()) return null;
  return !isUkLocation(value);
}

export function normaliseOfficeKey(address?: string | null): string | null {
  if (!address?.trim()) return null;
  return address
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(ltd|limited|the|unit|suite|floor)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function joinAddressParts(parts: Array<string | null | undefined>): string {
  return parts
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(", ");
}

export const FINANCE_LINE_LABELS: Record<FinanceLine, string> = {
  "commercial-mortgages": "Commercial Mortgages",
  "bridging-loans": "Bridging Loans",
  "development-finance": "Development Finance",
  "foreign-national-buy-to-let-mortgages": "Foreign National BTL",
};

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  reviewing: "Reviewing",
  contacted: "Contacted",
  qualified: "Qualified",
  won: "Won",
  lost: "Lost",
  suppressed: "Suppressed",
};

export const PRIORITY_LABELS: Record<LeadPriority, string> = {
  hot: "Hot",
  warm: "Warm",
  cold: "Nurture",
};

export const COMPANY_TYPE_LABELS: Record<string, string> = {
  ltd: "Private limited company",
  plc: "Public limited company",
  llp: "Limited liability partnership",
  "registered-overseas-entity": "Registered overseas entity",
  "private-limited-company": "Private limited company",
  "private-unlimited-company": "Private unlimited company",
  "limited-partnership": "Limited partnership",
  "private-limited-guarant-nsc": "Private company limited by guarantee",
  "scottish-limited-partnership": "Scottish limited partnership",
};

export const ACCOUNTS_CATEGORY_LABELS: Record<string, string> = {
  "micro-entity": "Micro-entity accounts",
  small: "Small accounts",
  medium: "Medium accounts",
  full: "Full accounts",
  group: "Group accounts",
  dormant: "Dormant accounts",
  "total-exemption-full": "Total exemption full accounts",
  "total-exemption-small": "Total exemption small accounts",
  "unaudited-abridged": "Unaudited abridged accounts",
  "audited-abridged": "Audited abridged accounts",
  "accounts-type-unknown": "Accounts type unknown",
};

export function companyTypeLabel(value?: string | null): string {
  if (!value) return "Unknown type";
  return (
    COMPANY_TYPE_LABELS[value] ??
    value
      .replace(/-/g, " ")
      .replace(/\b\w/g, (character) => character.toUpperCase())
  );
}

export function accountsCategoryLabel(value?: string | null): string {
  if (!value) return "No accounts filed yet";
  return ACCOUNTS_CATEGORY_LABELS[value] ?? value.replace(/-/g, " ");
}

export function titleCaseCode(value: string): string {
  return value
    .replace(/-/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

const PERSON_TITLES = new Set([
  "mr",
  "mrs",
  "ms",
  "miss",
  "mx",
  "dr",
  "prof",
  "professor",
  "sir",
  "lord",
  "lady",
  "dame",
  "rev",
]);

export function normalizePersonName(name: string): string {
  const tokens = name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0 && !PERSON_TITLES.has(token));

  return tokens.sort().join(" ");
}

export function findMatchingOfficerForPsc(
  pscName: string,
  officers: OfficerSummary[],
): OfficerSummary | null {
  const target = normalizePersonName(pscName);
  if (!target) return null;

  const activeMatch = officers.find(
    (officer) => officer.active && normalizePersonName(officer.name) === target,
  );
  if (activeMatch) return activeMatch;

  return (
    officers.find((officer) => normalizePersonName(officer.name) === target) ??
    null
  );
}
