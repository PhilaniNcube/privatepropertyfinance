import config from "@payload-config";
import { getPayload } from "payload";
import {
  FINANCE_LINE_LABELS,
  formatDateUk,
  PRIORITY_LABELS,
  STATUS_LABELS,
  todayIso,
} from "@/lib/leads/format";
import { getLeads } from "@/lib/leads/store";

function csvCell(value: unknown): string {
  const text =
    value === null || value === undefined
      ? ""
      : typeof value === "string"
        ? value
        : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function csvRow(values: unknown[]): string {
  return values.map(csvCell).join(",");
}

export async function GET(request: Request) {
  const payload = await getPayload({ config });
  let user: unknown = null;
  try {
    const auth = await payload.auth({ headers: request.headers });
    user = auth.user;
  } catch {
    user = null;
  }
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const leads = await getLeads();
  const exportable = leads.filter((lead) => lead.status !== "suppressed");
  const suppressedCount = leads.length - exportable.length;

  const header = [
    "Company name",
    "Company number",
    "Finance line",
    "Status",
    "Priority",
    "Score",
    "Source",
    "Company type",
    "Company status",
    "Incorporated",
    "Registered office",
    "SIC codes",
    "Accounts category",
    "Non-UK decision maker",
    "Serial developer / operator",
    "Exit lender",
    "Exit window opens",
    "Estimated charge maturity",
    "Signals",
    "Officers",
    "PSCs",
    "Charges",
    "Last contacted",
    "Updated",
    "Notes",
  ];

  const rows = exportable.map((lead) =>
    csvRow([
      lead.companyName,
      lead.companyNumber,
      FINANCE_LINE_LABELS[lead.financeLine],
      STATUS_LABELS[lead.status],
      PRIORITY_LABELS[lead.priority],
      lead.score,
      lead.source === "demo" ? "Demo sample" : "Companies House",
      lead.companyType ?? "",
      lead.companyStatus ?? "",
      lead.incorporatedAt ? formatDateUk(lead.incorporatedAt) : "",
      lead.registeredOffice ?? "",
      lead.sicCodes.join(" "),
      lead.accountsCategory ?? "",
      lead.nonUkResidency ? "Yes" : "No",
      lead.serialDeveloper ? "Yes" : "No",
      lead.exitLenderName ?? "",
      lead.exitWindowDate ? formatDateUk(lead.exitWindowDate) : "",
      lead.chargeMaturityDate ? formatDateUk(lead.chargeMaturityDate) : "",
      lead.signals.map((signal) => `${signal.label}: ${signal.detail}`).join(" | "),
      lead.officers
        .map(
          (officer) =>
            `${officer.name} (${officer.role}${officer.active ? "" : ", resigned"}${officer.countryOfResidence || officer.nationality ? `, ${officer.countryOfResidence || officer.nationality}` : ""}${officer.appointmentCount != null ? `, ${officer.appointmentCount} appointments` : ""})`,
        )
        .join(" | "),
      lead.pscs
        .map(
          (psc) =>
            `${psc.name} (${psc.countryOfResidence || psc.nationality || "location unknown"}${psc.naturesOfControl?.length ? `, ${psc.naturesOfControl.join("/")}` : ""})`,
        )
        .join(" | "),
      lead.charges
        .map(
          (charge) =>
            `${charge.personsEntitled.join("/") || "Lender unknown"} (${charge.status}${charge.createdOn ? `, created ${formatDateUk(charge.createdOn)}` : ""}${charge.isWatchlistMatch ? ", watchlist" : ""}${charge.estimatedMaturityDate ? `, est. maturity ${formatDateUk(charge.estimatedMaturityDate)}` : ""})`,
        )
        .join(" | "),
      lead.lastContactedAt ? formatDateUk(lead.lastContactedAt) : "",
      lead.updatedAt ? formatDateUk(lead.updatedAt) : "",
      lead.notes ?? "",
    ]),
  );

  const csv = `\uFEFF${[csvRow(header), ...rows].join("\r\n")}\r\n`;
  const filename = `ppf-leads-${todayIso()}.csv`;

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Export-Count": String(exportable.length),
      "X-Suppressed-Excluded": String(suppressedCount),
    },
  });
}
