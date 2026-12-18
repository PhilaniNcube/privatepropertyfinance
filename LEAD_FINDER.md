# Lead Finder (Companies House dashboard)

An authenticated internal lead-intelligence dashboard under the `(dashboard)` route group at `/leads`. It turns Companies House public filings into scored leads for the four Private Property Finance lines:

- Commercial Mortgages
- Bridging Loans
- Development Finance
- Foreign National Buy-to-Let (including UK SPVs)

## Access

The dashboard uses the existing Payload `users` collection. Sign in at `/leads-signin` with a CMS account, or go to `/admin` to create/invite users as normal. `/leads/*` redirects unauthenticated visitors to the sign-in page. `/leads/export` returns 401 without a session. Search pages are marked `noindex`.

## Routes

| Route | Purpose |
| --- | --- |
| `/leads` | Overview: KPIs, four playbook cards, priority leads, charge exit watchlist |
| `/leads/discover` | Search workbench: playbook tabs, custom advanced search, paginated qualified results with score breakdowns, save / copy outreach brief |
| `/leads/directors` | Directors & PSCs directory: paginated search across companies or officer names with interactive portfolio & charges inspection |
| `/leads/pipeline` | Saved leads board by stage with search/finance-line/priority filters |
| `/leads/pipeline/[id]` | Lead detail: score explanation, signals, officers/PSCs, charges/maturity, notes timeline, stage updates, outreach brief, compliance |
| `/leads/settings` | API connection/rate budget, editable bridging lender watchlist & term assumptions, suppression list, compliance checklist, production roadmap |
| `/leads/export` | Authenticated CSV export; excludes suppressed leads |
| `/leads-signin` | Custom sign-in screen posting to Payload's `/api/users/login` |

## Features built from the research

### 1. Discovery playbooks (`lib/leads/playbooks.ts`)

| Finance line / playbook | Advanced Search inputs | Qualification | Scoring focus |
| --- | --- | --- | --- |
| Development Finance | Active companies, SIC `41100,41202,68100`, incorporated in last 90 days (editable) | Officers, appointment history, PSCs | Development SIC + fresh SPV + serial developer + decision-maker coverage |
| Foreign National BTL | Dual search when company type is Any: `registered-overseas-entity` **and** UK property SPVs (`68100,68209`, `ltd`) | Officers + PSC residency (non-UK country) | Overseas entity/SPV + non-UK residency + appointment track record + freshness |
| Bridging & Refinance | Property/development SIC codes `68100,68209,41100,41202` | Charges endpoint: persons entitled, status, created date | Watchlist lender match + active charge + exit window timing |
| Commercial Mortgages | Property SIC codes `68100,68209`, established >24 months (editable) | Company profile accounts category + charges | Established history + SMALL/FULL accounts + existing debt + serial operator |
| Custom search | Any combination of name keyword, comma-separated SIC codes, company type, location, incorporation dates | Same engine as above | Finance line selectable (defaults to Commercial) |

Advanced search uses one API call for multiple comma-separated SIC codes (something the Companies House web UI cannot do). The foreign national playbook runs two searches so older overseas entities and newly formed UK SPVs are both captured. Each page qualifies a capped number of companies (3 / 5 / 8) to protect the 600 requests / 5 minutes quota, with pagination across up to Companies House's 5,000-result advanced-search cap per query.

### 2. Enrichment and signals (`lib/leads/discovery.ts`, `lib/leads/scoring.ts`)

- Company profile (`/company/{number}`): type, status, incorporation date, registered office, SIC, accounts category.
- Officers (`/officers`): active/resigned, nationality, country of residence, occupation. Up to two active officers per company get a capped appointment-history lookup (`/officers/{id}/appointments`) to identify serial developers / portfolio operators.
- PSCs (`/persons-with-significant-control`): residency/nationality, nature of control, ceased status.
- Charges (`/charges`): status, created/delivered dates, persons entitled, amount secured.
- Watchlist matching: editable lender list matched case-insensitively against `persons_entitled`.
- Exit timing: estimated maturity = charge creation + bridge term months for watchlist lenders (default 12-month term, 12-month lead time so facilities completing within 12 months are highlighted immediately). For non-watchlist active charges, standard 2-year / 3-year / 5-year fixed-term milestones are estimated so refinance opportunities completing within 12 months surface across all finance lines.
- Residency check: non-UK country of residence/nationality on officers or PSCs.
- Registered-office deduplication: normalises addresses and flags results sharing a registered office (likely formation agent/accountant).
- Explainable scoring 0–100 with a stored breakdown (`scoreBreakdown`) and priority bands: Hot ≥75, Warm 50–74, Nurture <50.
- Shared address warnings, dormant-account penalties, foreign-BTL "no non-UK residency" warnings.

### 3. Persistence and pipeline (`payload/collections/Leads.ts`, `lib/leads/store.ts`)

- Payload collection `leads` stores company facts, scores, breakdown, signals, officers, PSCs, charges, source query, outreach brief, notes, activities and stage.
- Global `lead-settings` stores the watchlist, bridge term and follow-up lead time.
- Upsert on `companyNumber`; re-saving refreshes signals while preserving status/notes/activity.
- Stages: New → Reviewing → Contacted → Qualified → Won, plus Lost and Suppressed.
- Marking a lead Contacted records `lastContactedAt`.
- Every save/stage change/note is appended to the activity timeline with user email and timestamp.
- Outreach brief is generated server-side from the signals, decision makers, charges and suggested opening angle; copyable to clipboard.

### 4. Compliance

- Suppressed leads are flagged on every screen, excluded from CSV export, and can only be restored by an `admin` CMS user.
- Settings page shows the suppression list, UK GDPR checklist and data-use reminders.
- Demo mode labels every sample company as illustrative and never mixes sample records with live filings.
- No contact details are invented or supplied by Companies House; the UI reminds users to enrich via their approved B2B tool and honour opt-outs.

### 5. Demo mode

If `COMPANIES_HOUSE_API_KEY` is not set, discovery returns clearly labelled demo companies covering all four playbooks (overseas directors, serial developer, watchlist charge with open exit window, approaching exit window, established commercial company, dormant/shared-office company, one-off buyer). This makes the dashboard, scoring, pipeline and export usable before a key is configured.

## Setup

Add to `.env.local`:

```bash
COMPANIES_HOUSE_API_KEY=your-key-here
```

Get a free key at <https://developer.company-information.service.gov.uk/>. The key is used server-side only via HTTP Basic auth (key as username, blank password) against `https://api.company-information.service.gov.uk`. Without it the dashboard runs in demo mode.

Apply the Payload migration to a fresh/production database with `pnpm db:migrate` (or let Payload dev push sync a development database). The new migration is `payload/migrations/20261216_144147.ts`.

## Operational notes and limits

- **Rate limit:** 600 requests / 5 minutes per key. Each company qualification costs ~4–5 requests; discovery paginates at 3 / 5 / 8 companies per page (up to Companies House's 5,000-result advanced-search cap per query). The rate budget is tracked in-process and displayed in Settings/Discover.
- **Streaming API not included in this phase:** a long-lived streaming listener does not fit a request/response Next.js route. The research path is a separate worker that persists the latest `timepoint`, reconnects after the nightly UK-time disconnect, and writes new signals into the same database/queue. The Settings page documents this as the next production phase.
- **Monthly bulk snapshot not included:** import the ~2.3 GB CSV snapshot in an offline job if a baseline company database is needed; the dashboard currently discovers on demand.
- **Turso PSC Bulk Directory (`/leads/directors`):** stores active non-UK resident PSCs across all sectors plus active UK-resident PSCs of UK property/development SIC (`41xxx` / `68xxx`) companies in `ch_psc_directory` (with `ch_sync_runs` audit log) for instant multi-filter SQL search (`0` Companies House API calls). Refreshed weekly via `.github/workflows/refresh-psc-index.yml` (Sunday `04:00 UTC`, requires GitHub Actions secrets `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`) or locally via `pnpm sync:psc`. Set `PSC_SYNC_SCOPE=all` (or pass `--scope=all`) to include all UK industries.
- **Turso Mortgage Index (`ch_company_mortgages`):** a separate slim table storing only active companies with `Mortgages.NumMortOutstanding > 0` (scoped to property/dev SICs, overseas entities, and indexed PSC companies — `0` writes/FTS churn on `ch_psc_directory`). Synced automatically only when the monthly `BasicCompanyData` snapshot date changes, or on demand via `pnpm sync:psc -- --mortgages-only` (`--force-mortgages` to override snapshot skip). Powers the **Outstanding charges only** and **Charges completing within 12 months** filters on `/leads/discover` and `/leads/directors`, plus outstanding-charge badges in the directors table.
- **Enrichment/CRM not included:** Companies House never returns emails, phones or websites. Copy the outreach brief and enrich through your approved B2B provider; add CRM push when the target CRM is chosen.
- **Demo mode:** sample records use `DEMO0001`–`DEMO0010` company numbers and are not real filings.
- **Tuning:** watchlist and term assumptions are editable in `/leads/settings`; playbook defaults live in `lib/leads/playbooks.ts`; scoring weights live in `lib/leads/scoring.ts`.

## Key files

- `app/(dashboard)/layout.tsx` — route-group root layout, noindex metadata
- `app/(dashboard)/leads-signin/page.tsx` — sign-in
- `app/(dashboard)/leads/layout.tsx` — auth gate + dashboard shell
- `app/(dashboard)/leads/actions.ts` — authenticated server actions
- `app/(dashboard)/leads/.../page.tsx` — overview, discover, pipeline, detail, settings
- `app/(dashboard)/leads/export/route.ts` — CSV export
- `lib/companies-house/client.ts` — API client, Basic auth, rate tracker, errors
- `lib/leads/discovery.ts` — search planning, live qualification, demo selection
- `lib/leads/scoring.ts` — charge enrichment, scoring, signals, outreach brief
- `lib/leads/demo-data.ts` — demo dataset
- `lib/leads/store.ts` — Payload persistence helpers
- `payload/collections/Leads.ts` — saved leads collection
- `payload/globals/LeadSettings.ts` — watchlist/scoring global
