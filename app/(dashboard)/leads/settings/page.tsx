import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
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
import {
  COMPANIES_HOUSE_BASE_URL,
  getRateLimitStatus,
  isCompaniesHouseConfigured,
} from "@/lib/companies-house/client";
import { buttonClassName } from "@/components/leads/button-styles";
import {
  SettingsPscIndexPanel,
  SettingsPscIndexSkeleton,
  SettingsSuppressedPanel,
  SettingsSuppressedSkeleton,
  SettingsWatchlistPanel,
  SettingsWatchlistSkeleton,
} from "@/components/leads/sections/settings-sections";
import { PageHeader, Panel, Pill } from "@/components/leads/ui";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: "Settings",
};

async function RateBudgetCard() {
  // TODO: Cache Components adoption. Added to unblock the build: remove this connection() to re-trigger the error and review the fix options.
  await connection();
  const rate = getRateLimitStatus();

  return (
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
  );
}

export default function LeadsSettingsPage() {
  const mode = isCompaniesHouseConfigured() ? "live" : "demo";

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
              <Suspense
                fallback={
                  <div className="border border-line bg-[#FAFBF9] p-3.5">
                    <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                      <Timer className="h-3.5 w-3.5 text-ppf-mid" aria-hidden="true" />
                      Rate budget
                    </div>
                    <p className="mt-2 text-sm font-semibold text-ppf-green tabular-nums">
                      — / 600 used
                    </p>
                  </div>
                }
              >
                <RateBudgetCard />
              </Suspense>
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

          <Suspense fallback={<SettingsPscIndexSkeleton />}>
            <SettingsPscIndexPanel />
          </Suspense>

          <Suspense fallback={<SettingsWatchlistSkeleton />}>
            <SettingsWatchlistPanel />
          </Suspense>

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
          <Suspense fallback={<SettingsSuppressedSkeleton />}>
            <SettingsSuppressedPanel />
          </Suspense>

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
