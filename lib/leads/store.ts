import config from "@payload-config";
import { getPayload } from "payload";
import { cache } from "react";
import type { Lead as PayloadLead, LeadSetting } from "@/payload-types";
import { getPlaybook } from "./playbooks";
import { normaliseLeadSettings } from "./settings";
import type {
  ChargeSummary,
  FinanceLine,
  LeadActivity,
  LeadCandidate,
  LeadFinderSettings,
  LeadPriority,
  LeadSignal,
  LeadSource,
  LeadStatus,
  OfficerSummary,
  PscSummary,
  SavedLead,
  ScoreBreakdownItem,
} from "./types";

async function getPayloadClient() {
  return getPayload({ config });
}

function asArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value) return null;
  if (typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return null;
}

function toDateOnly(value?: string | null): string | null {
  if (!value) return null;
  return value.slice(0, 10);
}

function toPayloadDate(value?: string | null): string | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `${value}T00:00:00.000Z`;
  }
  return value;
}

function mapLeadDoc(doc: PayloadLead): SavedLead {
  return {
    id: doc.id,
    companyNumber: doc.companyNumber,
    companyName: doc.companyName,
    financeLine: doc.financeLine as FinanceLine,
    status: doc.status as LeadStatus,
    priority: doc.priority as LeadPriority,
    score: doc.score,
    source: doc.source as LeadSource,
    companyType: doc.companyType ?? null,
    companyStatus: doc.companyStatus ?? null,
    incorporatedAt: toDateOnly(doc.incorporatedAt),
    accountsCategory: doc.accountsCategory ?? null,
    registeredOffice: doc.registeredOffice ?? null,
    registeredOfficeKey: doc.registeredOfficeKey ?? null,
    sicCodes: asArray<string>(doc.sicCodes),
    nonUkResidency: Boolean(doc.nonUkResidency),
    serialDeveloper: Boolean(doc.serialDeveloper),
    chargeMaturityDate: toDateOnly(doc.chargeMaturityDate),
    exitWindowDate: toDateOnly(doc.exitWindowDate),
    exitLenderName: doc.exitLenderName ?? null,
    lenderMatches: asArray<string>(doc.lenderMatches),
    signals: asArray<LeadSignal>(doc.signals),
    scoreBreakdown: asArray<ScoreBreakdownItem>(doc.scoreBreakdown),
    officers: asArray<OfficerSummary>(doc.officers),
    pscs: asArray<PscSummary>(doc.pscs),
    charges: asArray<ChargeSummary>(doc.charges),
    sourceQuery: asRecord(doc.sourceQuery),
    outreachBrief: doc.outreachBrief ?? null,
    notes: doc.notes ?? null,
    activities: asArray<LeadActivity>(doc.activities),
    lastContactedAt: doc.lastContactedAt ?? null,
    updatedAt: doc.updatedAt ?? null,
    createdAt: doc.createdAt ?? null,
  };
}

export const getLeadSettings = cache(
  async (): Promise<{
    settings: LeadFinderSettings;
    persisted: boolean;
  }> => {
    try {
      const payload = await getPayloadClient();
      const global = await payload.findGlobal({
        slug: "lead-settings",
        depth: 0,
      });
      const typed = global as LeadSetting | null;
      const hasSavedLenders = Boolean(
        typed?.bridgingLenders && typed.bridgingLenders.length > 0,
      );
      return {
        settings: normaliseLeadSettings(typed),
        persisted: hasSavedLenders || Boolean(typed?.updatedAt),
      };
    } catch {
      return {
        settings: normaliseLeadSettings(null),
        persisted: false,
      };
    }
  },
);

export async function updateLeadSettings(
  settings: LeadFinderSettings,
): Promise<void> {
  const payload = await getPayloadClient();
  await payload.updateGlobal({
    slug: "lead-settings",
    data: {
      bridgingLenders: settings.bridgingLenders.map((name) => ({ name })),
      bridgeTermMonths: settings.bridgeTermMonths,
      followUpLeadMonths: settings.followUpLeadMonths,
    },
  });
}

export const getLeads = cache(async (): Promise<SavedLead[]> => {
  try {
    const payload = await getPayloadClient();
    const result = await payload.find({
      collection: "leads",
      sort: "-score",
      limit: 500,
      depth: 0,
    });
    return result.docs.map(mapLeadDoc);
  } catch (error) {
    console.warn("Unable to load saved leads:", error);
    return [];
  }
});

export async function getLeadByCompanyNumber(
  companyNumber: string,
): Promise<SavedLead | null> {
  try {
    const payload = await getPayloadClient();
    const result = await payload.find({
      collection: "leads",
      where: { companyNumber: { equals: companyNumber } },
      limit: 1,
      depth: 0,
    });
    return result.docs[0] ? mapLeadDoc(result.docs[0]) : null;
  } catch {
    return null;
  }
}

export async function getSavedLeadIdMap(
  companyNumbers: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const unique = Array.from(
    new Set(companyNumbers.map((num) => num.trim()).filter(Boolean)),
  );
  if (unique.length === 0) return map;
  try {
    const payload = await getPayloadClient();
    for (let i = 0; i < unique.length; i += 100) {
      const chunk = unique.slice(i, i + 100);
      const result = await payload.find({
        collection: "leads",
        where: { companyNumber: { in: chunk } },
        limit: chunk.length,
        depth: 0,
        select: { companyNumber: true },
      });
      for (const doc of result.docs) {
        if (doc.companyNumber) {
          map.set(doc.companyNumber, doc.id);
        }
      }
    }
  } catch {
    // Ignore lookup errors; results render as unsaved.
  }
  return map;
}

export const getLeadById = cache(
  async (id: number): Promise<SavedLead | null> => {
    try {
      const payload = await getPayloadClient();
      const doc = await payload.findByID({
        collection: "leads",
        id,
        depth: 0,
      });
      return doc ? mapLeadDoc(doc) : null;
    } catch {
      return null;
    }
  },
);

function candidateToLeadData(candidate: LeadCandidate) {
  const lenderMatches = Array.from(
    new Set(
      candidate.charges
        .filter((charge) => charge.isWatchlistMatch && charge.lenderMatch)
        .map((charge) => charge.lenderMatch as string),
    ),
  );

  const playbook = candidate.playbook ? getPlaybook(candidate.playbook) : null;

  return {
    companyNumber: candidate.companyNumber,
    companyName: candidate.companyName,
    financeLine: candidate.financeLine,
    priority: candidate.priority,
    score: candidate.score,
    source: candidate.source,
    companyType: candidate.companyType ?? null,
    companyStatus: candidate.companyStatus ?? null,
    incorporatedAt: toPayloadDate(candidate.incorporatedAt),
    accountsCategory: candidate.accountsCategory ?? null,
    registeredOffice: candidate.registeredOffice ?? null,
    registeredOfficeKey: candidate.registeredOfficeKey ?? null,
    sicCodes: candidate.sicCodes,
    nonUkResidency: candidate.nonUkResidency,
    serialDeveloper: candidate.serialDeveloper,
    chargeMaturityDate: toPayloadDate(
      candidate.estimatedExitWindow?.estimatedMaturityDate ?? null,
    ),
    exitWindowDate: toPayloadDate(
      candidate.estimatedExitWindow?.exitWindowDate ?? null,
    ),
    exitLenderName: candidate.estimatedExitWindow?.lenderName ?? null,
    lenderMatches,
    signals: candidate.signals,
    scoreBreakdown: candidate.breakdown,
    officers: candidate.officers,
    pscs: candidate.pscs,
    charges: candidate.charges,
    sourceQuery: {
      playbook: candidate.playbook ?? null,
      playbookName: playbook?.name ?? "Custom search",
      generatedAt: new Date().toISOString(),
    },
    outreachBrief: candidate.outreachBrief,
  };
}

export async function saveCandidateToPipeline(
  candidate: LeadCandidate,
  userEmail: string,
): Promise<{ lead: SavedLead; created: boolean }> {
  const payload = await getPayloadClient();
  const existing = await payload.find({
    collection: "leads",
    where: { companyNumber: { equals: candidate.companyNumber } },
    limit: 1,
    depth: 0,
  });

  const baseData = candidateToLeadData(candidate);

  if (existing.docs[0]) {
    const current = existing.docs[0];
    const updated = await payload.update({
      collection: "leads",
      id: current.id,
      data: baseData,
    });
    return { lead: mapLeadDoc(updated), created: false };
  }

  const now = new Date().toISOString();
  const savedActivity: LeadActivity = {
    id: `saved-${Date.now()}`,
    type: "saved",
    text: candidate.isDemo
      ? "Saved from the demo discovery workbench"
      : "Saved from Companies House discovery",
    at: now,
    by: userEmail,
  };

  const created = await payload.create({
    collection: "leads",
    data: {
      ...baseData,
      status: "new",
      activities: [savedActivity],
    },
  });

  return { lead: mapLeadDoc(created), created: true };
}

export async function updateLeadStatus(
  leadId: number,
  status: LeadStatus,
  userEmail: string,
): Promise<SavedLead | null> {
  const payload = await getPayloadClient();
  let current: PayloadLead;
  try {
    current = await payload.findByID({
      collection: "leads",
      id: leadId,
      depth: 0,
    });
  } catch {
    return null;
  }

  const statusLabels: Record<LeadStatus, string> = {
    new: "New",
    reviewing: "Reviewing",
    contacted: "Contacted",
    qualified: "Qualified",
    won: "Won",
    lost: "Lost",
    suppressed: "Suppressed — do not contact",
  };

  const now = new Date().toISOString();
  const activities = asArray<LeadActivity>(current.activities);
  if (current.status !== status) {
    activities.push({
      id: `status-${Date.now()}`,
      type: "status",
      text: `Stage changed from ${statusLabels[current.status as LeadStatus] ?? current.status} to ${statusLabels[status]}`,
      at: now,
      by: userEmail,
    });
  }

  const updated = await payload.update({
    collection: "leads",
    id: leadId,
    data: {
      status,
      activities,
      ...(status === "contacted" ? { lastContactedAt: now } : {}),
    },
  });
  return mapLeadDoc(updated);
}

export async function addLeadNote(
  leadId: number,
  note: string,
  userEmail: string,
): Promise<SavedLead | null> {
  const payload = await getPayloadClient();
  let current: PayloadLead;
  try {
    current = await payload.findByID({
      collection: "leads",
      id: leadId,
      depth: 0,
    });
  } catch {
    return null;
  }

  const activities = asArray<LeadActivity>(current.activities);
  activities.push({
    id: `note-${Date.now()}`,
    type: "note",
    text: note,
    at: new Date().toISOString(),
    by: userEmail,
  });

  const updated = await payload.update({
    collection: "leads",
    id: leadId,
    data: {
      notes: note,
      activities,
    },
  });
  return mapLeadDoc(updated);
}
