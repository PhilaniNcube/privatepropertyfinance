import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { restoreSuppressedLeadAction } from "@/app/(dashboard)/leads/actions";
import { requireLeadUser } from "@/lib/leads/auth";
import {
  FINANCE_LINE_LABELS,
  formatDateTimeUk,
  formatDateUk,
} from "@/lib/leads/format";
import { getPscIndexStatus } from "@/lib/leads/psc-index-db";
import { getLeadSettings, getLeads } from "@/lib/leads/store";
import { SettingsForm } from "@/components/leads/settings-form";
import { SubmitButton } from "@/components/leads/submit-button";
import { EmptyState, Panel, Pill, Skeleton } from "@/components/leads/ui";

export async function SettingsPscIndexPanel() {
  await requireLeadUser();
  const pscIndex = await getPscIndexStatus({ includeExactCounts: true });

  return (
    <Panel
      eyebrow="Turso bulk index"
      title="Companies House PSC Directory"
      action={
        <Pill tone={pscIndex.hasRows ? "positive" : "warning"}>
          {pscIndex.hasRows ? "Indexed" : "Not synced yet"}
        </Pill>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="border border-line bg-[#FAFBF9] p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
            Total active PSCs
          </p>
          <p className="mt-2 text-lg font-semibold text-ppf-green tabular-nums">
            {pscIndex.totalPscs.toLocaleString("en-GB")}
          </p>
        </div>
        <div className="border border-line bg-[#FAFBF9] p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
            Non-UK resident
          </p>
          <p className="mt-2 text-lg font-semibold text-ppf-green tabular-nums">
            {pscIndex.nonUkPscs.toLocaleString("en-GB")}
          </p>
        </div>
        <div className="border border-line bg-[#FAFBF9] p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
            UK property / dev SIC
          </p>
          <p className="mt-2 text-lg font-semibold text-ppf-green tabular-nums">
            {pscIndex.ukPscs.toLocaleString("en-GB")}
          </p>
        </div>
        <div className="border border-line bg-[#FAFBF9] p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
            Weekly refresh
          </p>
          <p className="mt-2 text-sm font-semibold text-ppf-green">
            Sundays 04:00 UTC
          </p>
          <p className="mt-0.5 text-[11px] text-ink/55">
            GitHub Actions diff-sync
          </p>
        </div>
      </div>

      {pscIndex.latestRun ? (
        <p className="mt-4 text-[12px] leading-relaxed text-ink/65">
          Latest sync (
          <span className="font-semibold">{pscIndex.latestRun.status}</span> ·{" "}
          {pscIndex.latestRun.scope}):{" "}
          {pscIndex.latestRun.rowsUpserted.toLocaleString("en-GB")} upserted,{" "}
          {pscIndex.latestRun.rowsUnchanged.toLocaleString("en-GB")} unchanged,{" "}
          {pscIndex.latestRun.rowsPruned.toLocaleString("en-GB")} pruned
          {pscIndex.latestRun.completedAt
            ? ` · finished ${formatDateTimeUk(pscIndex.latestRun.completedAt)}`
            : ""}
          .
        </p>
      ) : (
        <p className="mt-4 text-[12px] leading-relaxed text-ink/65">
          No bulk sync run recorded yet. Add{" "}
          <code className="rounded bg-[#F4F5F2] px-1 py-0.5 text-[11px]">
            TURSO_DATABASE_URL
          </code>{" "}
          and{" "}
          <code className="rounded bg-[#F4F5F2] px-1 py-0.5 text-[11px]">
            TURSO_AUTH_TOKEN
          </code>{" "}
          to your GitHub repository secrets to run the weekly{" "}
          <code className="rounded bg-[#F4F5F2] px-1 py-0.5 text-[11px]">
            .github/workflows/refresh-psc-index.yml
          </code>{" "}
          workflow, or run{" "}
          <code className="rounded bg-[#F4F5F2] px-1 py-0.5 text-[11px]">
            pnpm sync:psc
          </code>{" "}
          locally.
        </p>
      )}
    </Panel>
  );
}

export function SettingsPscIndexSkeleton() {
  return (
    <Panel eyebrow="Turso bulk index" title="Companies House PSC Directory">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="border border-line bg-[#FAFBF9] p-3.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-3 h-6 w-20" />
          </div>
        ))}
      </div>
      <Skeleton className="mt-4 h-4 w-72" />
    </Panel>
  );
}

export async function SettingsWatchlistPanel() {
  await requireLeadUser();
  const { settings, persisted } = await getLeadSettings();

  return (
    <Panel
      eyebrow="Signal tuning"
      title="Bridging lender watchlist & exit timing"
      action={
        <Pill tone={persisted ? "positive" : "neutral"}>
          {persisted ? "Custom saved" : "Using defaults"}
        </Pill>
      }
    >
      <p className="mb-4 text-[12px] leading-relaxed text-ink/60">
        The watchlist is matched case-insensitively against the persons entitled
        on each charge. Charges from watchlist lenders are scored as a stronger
        refinance trigger, and the charge creation date is used to estimate an
        exit window before a typical bridge matures.
      </p>
      <SettingsForm
        lenders={settings.bridgingLenders}
        bridgeTermMonths={settings.bridgeTermMonths}
        followUpLeadMonths={settings.followUpLeadMonths}
      />
    </Panel>
  );
}

export function SettingsWatchlistSkeleton() {
  return (
    <Panel
      eyebrow="Signal tuning"
      title="Bridging lender watchlist & exit timing"
    >
      <Skeleton className="mb-4 h-10 w-full" />
      <div className="space-y-4">
        <Skeleton className="h-28 w-full" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
        <Skeleton className="h-9 w-32" />
      </div>
    </Panel>
  );
}

export async function SettingsSuppressedPanel() {
  const user = await requireLeadUser();
  const leads = await getLeads();
  const suppressed = leads.filter((lead) => lead.status === "suppressed");

  return (
    <Panel
      eyebrow="UK GDPR"
      title="Suppression list"
      action={
        <Pill tone={suppressed.length ? "danger" : "neutral"}>
          {suppressed.length} suppressed
        </Pill>
      }
    >
      <p className="mb-4 text-[12px] leading-relaxed text-ink/60">
        Opt-outs and do-not-contact records. Suppressed leads are hidden from
        CSV exports and flagged on every screen. Only an admin can restore a
        record after reviewing the request.
      </p>
      {suppressed.length ? (
        <ul className="divide-y divide-line border border-line">
          {suppressed.map((lead) => (
            <li
              key={lead.id}
              className="flex flex-wrap items-start justify-between gap-3 px-3.5 py-3"
            >
              <div className="min-w-0">
                <Link
                  href={`/leads/pipeline/${lead.id}`}
                  className="text-sm font-semibold text-ppf-green hover:text-ppf-mid"
                >
                  {lead.companyName}
                </Link>
                <p className="mt-0.5 text-[11px] text-ink/50">
                  No. {lead.companyNumber} ·{" "}
                  {FINANCE_LINE_LABELS[lead.financeLine]} · updated{" "}
                  {formatDateUk(lead.updatedAt)}
                </p>
              </div>
              {user.role === "admin" ? (
                <form action={restoreSuppressedLeadAction.bind(null, lead.id)}>
                  <SubmitButton
                    variant="danger"
                    size="sm"
                    pendingText="Restoring…"
                  >
                    Restore
                  </SubmitButton>
                </form>
              ) : (
                <Pill tone="neutral">Admin only</Pill>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={<ShieldCheck className="h-7 w-7" aria-hidden="true" />}
          title="No suppressed leads"
          description="If someone asks not to be contacted, open their lead and move it to Suppressed. It will appear here for audit."
        />
      )}
    </Panel>
  );
}

export function SettingsSuppressedSkeleton() {
  return (
    <Panel eyebrow="UK GDPR" title="Suppression list">
      <Skeleton className="mb-4 h-10 w-full" />
      <div className="space-y-2.5 border border-line p-3.5">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-3 w-56" />
      </div>
    </Panel>
  );
}
