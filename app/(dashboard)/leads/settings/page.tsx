import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Database,
  KeyRound,
  ListChecks,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Timer,
} from "lucide-react";
import { restoreSuppressedLeadAction } from "@/app/(dashboard)/leads/actions";
import { requireLeadUser } from "@/lib/leads/auth";
import {
  COMPANIES_HOUSE_BASE_URL,
  getRateLimitStatus,
  isCompaniesHouseConfigured,
} from "@/lib/companies-house/client";
import { getPscIndexStatus } from "@/lib/leads/psc-index-db";
import { FINANCE_LINE_LABELS, formatDateTimeUk, formatDateUk } from "@/lib/leads/format";
import { getLeadSettings, getLeads } from "@/lib/leads/store";
import { buttonClassName } from "@/components/leads/button-styles";
import { SettingsForm } from "@/components/leads/settings-form";
import { SubmitButton } from "@/components/leads/submit-button";
import { EmptyState, PageHeader, Panel, Pill } from "@/components/leads/ui";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function LeadsSettingsPage() {
  const user = await requireLeadUser();
  const { settings, persisted } = await getLeadSettings();
  const leads = await getLeads();
  const pscIndex = await getPscIndexStatus({ includeExactCounts: true });
  const mode = isCompaniesHouseConfigured() ? "live" : "demo";
  const rate = getRateLimitStatus();
  const suppressed = leads.filter((lead) => lead.status === "suppressed");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Configuration & compliance"
        title="Tune the signals, protect the data."
        description="Set the bridging lender watchlist and term assumptions, check the Companies House connection and review opt-outs. Suppressed leads are excluded from outreach and CSV exports."
      />

      <div className="grid gap-5 xl:grid-cols-[1.12fr_0.88fr]">
        <div className="space-y-5">
          <Panel
            eyebrow="Companies House"
            title="API connection"
            action={
              <Pill tone={mode === "live" ? "positive" : "warning"}>
                {mode === "live" ? "Live API" : "Demo mode"}
              </Pill>
            }
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="border border-line bg-[#FAFBF9] p-3.5">
                <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                  <KeyRound className="h-3.5 w-3.5 text-ppf-mid" aria-hidden="true" />
                  API key
                </div>
                <p className="mt-2 text-sm font-semibold text-ppf-green">
                  {mode === "live" ? "Configured" : "Not configured"}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-ink/55">
                  Server-side env var{" "}
                  <code className="rounded bg-white px-1 py-0.5 text-[10px] ring-1 ring-line">
                    COMPANIES_HOUSE_API_KEY
                  </code>
                  . Sent as HTTP Basic auth (key as username, blank password)
                  and never exposed to the browser.
                </p>
              </div>
              <div className="border border-line bg-[#FAFBF9] p-3.5">
                <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                  <Timer className="h-3.5 w-3.5 text-ppf-mid" aria-hidden="true" />
                  Rate budget
                </div>
                <p className="mt-2 text-sm font-semibold text-ppf-green tabular-nums">
                  {rate.used} / {rate.limit} used
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-ink/55">
                  {rate.remaining} requests remaining in the rolling 5-minute
                  window
                  {rate.resetsInSeconds > 0
                    ? ` · oldest slot clears in ~${Math.max(1, Math.ceil(rate.resetsInSeconds / 60))}m`
                    : ""}
                  .
                </p>
              </div>
              <div className="border border-line bg-[#FAFBF9] p-3.5">
                <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                  <Database className="h-3.5 w-3.5 text-ppf-mid" aria-hidden="true" />
                  Base URL
                </div>
                <p className="mt-2 break-all font-mono text-[11px] leading-relaxed text-ink/70">
                  {COMPANIES_HOUSE_BASE_URL}
                </p>
              </div>
              <div className="border border-line bg-[#FAFBF9] p-3.5">
                <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                  <Clock3 className="h-3.5 w-3.5 text-ppf-mid" aria-hidden="true" />
                  Qualification cap
                </div>
                <p className="mt-2 text-sm font-semibold text-ppf-green">
                  3 / 5 / 8 companies per run
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-ink/55">
                  Each company costs ~4–5 requests (profile, officers, PSCs,
                  charges, up to two officer appointment lookups) to protect
                  quota.
                </p>
              </div>
            </div>

            {mode === "demo" ? (
              <div className="mt-4 border border-[#FEDF89] bg-[#FFFAEB] px-4 py-3 text-[12px] leading-relaxed text-[#93370D]">
                <p className="font-semibold">Switch to live Companies House data</p>
                <p className="mt-1">
                  Register for a free key at{" "}
                  <span className="font-mono text-[11px]">
                    developer.company-information.service.gov.uk
                  </span>
                  , add{" "}
                  <code className="rounded bg-white/60 px-1 py-0.5 text-[11px]">
                    COMPANIES_HOUSE_API_KEY=your-key
                  </code>{" "}
                  to{" "}
                  <code className="rounded bg-white/60 px-1 py-0.5 text-[11px]">
                    .env.local
                  </code>{" "}
                  and restart the dev server. Until then, discovery returns
                  clearly labelled demo samples.
                </p>
              </div>
            ) : (
              <div className="mt-4 flex items-start gap-2 border border-[#ABEFC6] bg-[#ECFDF3] px-4 py-2.5 text-[12px] leading-relaxed text-[#067647]">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <p>
                  Live mode is active. Search runs query the public
                  Companies House API directly; saved leads keep their source
                  flag so demo samples are never confused with live filings.
                </p>
              </div>
            )}
          </Panel>

          <Panel
            eyebrow="Turso bulk index"
            title="Companies House PSC Directory"
            action={
              <Pill tone={pscIndex.totalPscs > 0 ? "positive" : "warning"}>
                {pscIndex.totalPscs > 0 ? "Indexed" : "Not synced yet"}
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
                Latest sync (<span className="font-semibold">{pscIndex.latestRun.status}</span> ·{" "}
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
              The watchlist is matched case-insensitively against the persons
              entitled on each charge. Charges from watchlist lenders are scored
              as a stronger refinance trigger, and the charge creation date is
              used to estimate an exit window before a typical bridge matures.
            </p>
            <SettingsForm
              lenders={settings.bridgingLenders}
              bridgeTermMonths={settings.bridgeTermMonths}
              followUpLeadMonths={settings.followUpLeadMonths}
            />
          </Panel>

          <Panel eyebrow="Production path" title="Built now vs next phase">
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-ppf-mid">
                  <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                  In this dashboard
                </h3>
                <ul className="space-y-1.5 text-[12px] leading-relaxed text-ink/65">
                  <li>• Advanced Search playbooks for all four finance lines</li>
                  <li>• Officers &amp; PSC residency / appointment history</li>
                  <li>• Charges watchlist matching and estimated exit timing</li>
                  <li>• Explainable scoring, priority and shared-office flags</li>
                  <li>• Saved pipeline, notes, outreach brief and CSV export</li>
                  <li>• Suppression list and admin-only restore</li>
                </ul>
              </div>
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-ppf-mid">
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Next production phase
                </h3>
                <ul className="space-y-1.5 text-[12px] leading-relaxed text-ink/65">
                  <li>
                    • Streaming API worker (`companies`, `charges`, `filings`)
                    with persisted <code className="text-[10px]">timepoint</code>{" "}
                    and automatic reconnect after nightly disconnects
                  </li>
                  <li>
                    • Monthly bulk snapshot import (~2.3 GB CSV) for a baseline
                    company database
                  </li>
                  <li>
                    • External B2B enrichment (e.g. Apollo / Clay / Hunter) for
                    email and phone details — Companies House never supplies
                    them
                  </li>
                  <li>• CRM sync and scheduled daily digest</li>
                </ul>
              </div>
            </div>
            <p className="mt-4 border-t border-line pt-3 text-[11px] leading-relaxed text-ink/50">
              A long-lived streaming listener does not fit a request/response
              Next.js route. Run it as a separate worker (e.g. a cron-triggered
              queue consumer or container) that writes into the same database
              and exposes new signals to the discovery queue.
            </p>
          </Panel>
        </div>

        <div className="space-y-5">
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
              Opt-outs and do-not-contact records. Suppressed leads are hidden
              from CSV exports and flagged on every screen. Only an admin can
              restore a record after reviewing the request.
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

          <Panel eyebrow="Data use" title="Compliance checklist">
            <ul className="space-y-3 text-[12px] leading-relaxed text-ink/65">
              <li className="flex gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ppf-mid" aria-hidden="true" />
                <span>
                  <strong className="font-semibold text-ppf-green">
                    Lawful basis:
                  </strong>{" "}
                  document B2B legitimate interest for outreach and keep a
                  record of the assessment. Do not repurpose officer or PSC
                  personal data for unrelated marketing.
                </span>
              </li>
              <li className="flex gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ppf-mid" aria-hidden="true" />
                <span>
                  <strong className="font-semibold text-ppf-green">
                    Transparency:
                  </strong>{" "}
                  link to the{" "}
                  <Link
                    href="/privacy-policy"
                    className="font-semibold text-ppf-mid underline decoration-ppf-mid/40 underline-offset-2 hover:text-ppf-green"
                  >
                    privacy policy
                  </Link>{" "}
                  and explain where the company data came from.
                </span>
              </li>
              <li className="flex gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ppf-mid" aria-hidden="true" />
                <span>
                  <strong className="font-semibold text-ppf-green">
                    Opt-out:
                  </strong>{" "}
                  honour objections immediately by moving the lead to
                  Suppressed before any further contact.
                </span>
              </li>
              <li className="flex gap-2.5">
                <ShieldOff className="mt-0.5 h-4 w-4 shrink-0 text-ppf-mid" aria-hidden="true" />
                <span>
                  <strong className="font-semibold text-ppf-green">
                    Data minimisation:
                  </strong>{" "}
                  Companies House returns no contact details. Only store what
                  you need, and keep enrichment data in your approved B2B tool
                  with its own retention controls.
                </span>
              </li>
            </ul>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
              <Link
                href="/leads/discover"
                className={buttonClassName({ variant: "secondary", size: "sm" })}
              >
                Back to discovery
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </Panel>

          <Panel eyebrow="Reference" title="Route map">
            <ul className="space-y-2 text-[12px] text-ink/65">
              <li className="flex items-center justify-between gap-3">
                <code className="text-[11px]">/leads</code>
                <span>Overview &amp; playbooks</span>
              </li>
              <li className="flex items-center justify-between gap-3">
                <code className="text-[11px]">/leads/discover</code>
                <span>Search &amp; qualification</span>
              </li>
              <li className="flex items-center justify-between gap-3">
                <code className="text-[11px]">/leads/pipeline</code>
                <span>Saved stages &amp; detail</span>
              </li>
              <li className="flex items-center justify-between gap-3">
                <code className="text-[11px]">/leads/export</code>
                <span>CSV download (excludes suppressed)</span>
              </li>
              <li className="flex items-center justify-between gap-3">
                <code className="text-[11px]">/admin</code>
                <span>Payload CMS collections</span>
              </li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
