"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getLeadUser } from "@/lib/leads/auth";
import { parseLenderWatchlistText } from "@/lib/leads/settings";
import {
  addLeadNote,
  getLeadById,
  saveCandidateToPipeline,
  updateLeadSettings,
  updateLeadStatus,
} from "@/lib/leads/store";
import type { LeadCandidate, LeadStatus } from "@/lib/leads/types";

const leadStatusSchema = z.enum([
  "new",
  "reviewing",
  "contacted",
  "qualified",
  "won",
  "lost",
  "suppressed",
]);

const candidateGuardSchema = z
  .object({
    companyNumber: z.string().trim().min(1).max(60),
    companyName: z.string().trim().min(1).max(300),
    financeLine: z.enum([
      "commercial-mortgages",
      "bridging-loans",
      "development-finance",
      "foreign-national-buy-to-let-mortgages",
    ]),
    source: z.enum(["demo", "companies-house"]),
    score: z.number().min(0).max(100),
    priority: z.enum(["hot", "warm", "cold"]),
    sicCodes: z.array(z.string()).max(30),
    officers: z.array(z.unknown()).max(100),
    pscs: z.array(z.unknown()).max(100),
    charges: z.array(z.unknown()).max(100),
    signals: z.array(z.unknown()).max(30),
    breakdown: z.array(z.unknown()).max(30),
  })
  .passthrough();

function revalidateLeadPaths(leadId?: number) {
  revalidatePath("/leads");
  revalidatePath("/leads/discover");
  revalidatePath("/leads/pipeline");
  revalidatePath("/leads/settings");
  if (leadId) revalidatePath(`/leads/pipeline/${leadId}`);
}

export async function saveCandidateAction(
  candidate: LeadCandidate,
  _formData?: FormData,
): Promise<void> {
  const user = await getLeadUser();
  if (!user) return;

  const parsed = candidateGuardSchema.safeParse(candidate);
  if (!parsed.success) return;

  try {
    const { lead } = await saveCandidateToPipeline(candidate, user.email);
    revalidateLeadPaths(lead.id);
  } catch (error) {
    console.error("Failed to save lead:", error);
  }
}

export async function updateLeadStatusAction(
  leadId: number,
  formData: FormData,
): Promise<void> {
  const user = await getLeadUser();
  if (!user) throw new Error("Unauthorized");

  const parsedStatus = leadStatusSchema.safeParse(formData.get("status"));
  if (!parsedStatus.success) return;

  const current = await getLeadById(leadId);
  if (!current) return;

  const nextStatus = parsedStatus.data as LeadStatus;
  if (
    current.status === "suppressed" &&
    nextStatus !== "suppressed" &&
    user.role !== "admin"
  ) {
    throw new Error("Only an administrator can restore a suppressed lead.");
  }

  await updateLeadStatus(leadId, nextStatus, user.email);
  revalidateLeadPaths(leadId);
}

export type NoteActionState = {
  ok: boolean;
  message: string;
};

export async function addLeadNoteAction(
  leadId: number,
  _previousState: NoteActionState,
  formData: FormData,
): Promise<NoteActionState> {
  const user = await getLeadUser();
  if (!user) {
    return { ok: false, message: "Please sign in again to add notes." };
  }

  const note = String(formData.get("note") ?? "").trim();
  if (note.length < 2) {
    return { ok: false, message: "Add a short note first." };
  }
  if (note.length > 2000) {
    return { ok: false, message: "Keep notes under 2,000 characters." };
  }

  try {
    const updated = await addLeadNote(leadId, note, user.email);
    if (!updated) return { ok: false, message: "Lead not found." };
    revalidateLeadPaths(leadId);
    return { ok: true, message: "Note added to timeline." };
  } catch (error) {
    console.error("Failed to add lead note:", error);
    return { ok: false, message: "Could not save note. Please try again." };
  }
}

export type SettingsActionState = {
  ok: boolean;
  message: string;
};

export async function saveLeadSettingsAction(
  _previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const user = await getLeadUser();
  if (!user) {
    return { ok: false, message: "Please sign in again to update settings." };
  }

  const lendersText = String(formData.get("lenders") ?? "");
  const lenders = parseLenderWatchlistText(lendersText);
  if (lenders.length === 0) {
    return {
      ok: false,
      message: "Add at least one bridging lender to the watchlist.",
    };
  }

  const bridgeTermMonths = Number(formData.get("bridgeTermMonths"));
  const followUpLeadMonths = Number(formData.get("followUpLeadMonths"));
  if (
    !Number.isFinite(bridgeTermMonths) ||
    bridgeTermMonths < 1 ||
    bridgeTermMonths > 60
  ) {
    return {
      ok: false,
      message: "Typical bridge term must be between 1 and 60 months.",
    };
  }
  if (
    !Number.isFinite(followUpLeadMonths) ||
    followUpLeadMonths < 0 ||
    followUpLeadMonths >= bridgeTermMonths
  ) {
    return {
      ok: false,
      message:
        "Follow-up lead time must be zero or more months, and shorter than the bridge term.",
    };
  }

  try {
    await updateLeadSettings({
      bridgingLenders: lenders,
      bridgeTermMonths: Math.round(bridgeTermMonths),
      followUpLeadMonths: Math.round(followUpLeadMonths),
    });
    revalidateLeadPaths();
    return {
      ok: true,
      message: `Saved ${lenders.length} watchlist lender${lenders.length === 1 ? "" : "s"} and scoring assumptions.`,
    };
  } catch (error) {
    console.error("Failed to save lead settings:", error);
    return { ok: false, message: "Could not save settings. Please try again." };
  }
}

export async function restoreSuppressedLeadAction(
  leadId: number,
  _formData?: FormData,
): Promise<void> {
  const user = await getLeadUser();
  if (!user) throw new Error("Unauthorized");
  if (user.role !== "admin") {
    throw new Error("Only an administrator can restore a suppressed lead.");
  }
  const current = await getLeadById(leadId);
  if (!current || current.status !== "suppressed") return;
  await updateLeadStatus(leadId, "new", user.email);
  revalidateLeadPaths(leadId);
}
