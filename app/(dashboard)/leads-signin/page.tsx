import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { getLeadUser } from "@/lib/leads/auth";
import { isCompaniesHouseConfigured } from "@/lib/companies-house/client";
import { LoginForm } from "@/components/leads/login-form";
import { LogoMark } from "@/components/site/logo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
};

export default async function LeadsSignInPage() {
  const user = await getLeadUser();
  if (user) redirect("/leads");

  const liveMode = isCompaniesHouseConfigured();

  return (
    <div className="grid min-h-screen bg-[#002420] lg:grid-cols-[1.05fr_0.95fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden px-10 py-12 lg:flex xl:px-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-[#00665C]/40 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-40 right-[-10%] h-[480px] w-[480px] rounded-full bg-[#A7D7CE]/10 blur-3xl"
        />
        <Link href="/" className="relative flex items-center gap-3">
          <LogoMark variant="light" className="h-10 w-10" />
          <span>
            <span className="block font-serif text-xl leading-tight text-white">
              Private Property Finance
            </span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#A7D7CE]">
              Lead Intelligence
            </span>
          </span>
        </Link>

        <div className="relative max-w-lg">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#A7D7CE]">
            Companies House lead desk
          </p>
          <h1 className="mt-4 font-serif text-[clamp(2.4rem,4.2vw,3.7rem)] leading-[1.02] tracking-[-0.025em] text-white">
            Turn public filings into conversations before the competition.
          </h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-[#D7E8E2]/75">
            New SPVs, overseas decision makers, short-term charge maturities
            and established property companies — scored against the four
            Private Property Finance lines.
          </p>
          <ul className="mt-8 space-y-2.5 text-sm text-[#D7E8E2]/80">
            <li className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#A7D7CE]" />
              Development, bridging, commercial and foreign national BTL
              playbooks
            </li>
            <li className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#A7D7CE]" />
              Explainable scores, watchlist lender matching and exit timing
            </li>
            <li className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#A7D7CE]" />
              Shared pipeline, notes, suppression list and CSV export
            </li>
          </ul>
        </div>

        <p className="relative max-w-md text-[11px] leading-relaxed text-[#D7E8E2]/45">
          Internal B2B use only. Companies House provides public company data,
          never personal contact details. Maintain a lawful basis and honour
          opt-outs promptly.
        </p>
      </div>

      <div className="flex items-center justify-center bg-[#F4F5F2] px-5 py-10 sm:px-10">
        <div className="w-full max-w-[420px]">
          <div className="mb-7 flex items-center gap-3 lg:hidden">
            <LogoMark className="h-10 w-10" />
            <div>
              <p className="font-serif text-lg leading-tight text-ppf-green">
                Private Property Finance
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-ppf-mid">
                Lead Intelligence
              </p>
            </div>
          </div>

          <div className="border border-line bg-white p-6 shadow-[0_8px_30px_rgba(0,36,32,0.06)] sm:p-8">
            <div className="mb-5">
              <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-[3px] bg-ppf-wash text-ppf-green">
                <ShieldCheck className="h-[18px] w-[18px]" aria-hidden="true" />
              </div>
              <h2 className="font-serif text-2xl leading-tight text-ppf-green">
                Sign in to the lead desk
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink/60">
                This area is restricted to Private Property Finance CMS users.
              </p>
            </div>

            <div
              className={`mb-5 flex items-start gap-2 border px-3 py-2.5 text-[11.5px] leading-relaxed ${
                liveMode
                  ? "border-[#ABEFC6] bg-[#ECFDF3] text-[#067647]"
                  : "border-[#FEDF89] bg-[#FFFAEB] text-[#93370D]"
              }`}
            >
              <span
                className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${liveMode ? "bg-[#12B76A]" : "bg-[#F79009]"}`}
                aria-hidden="true"
              />
              <p>
                {liveMode
                  ? "Live Companies House API key detected. Searches will query public filings directly."
                  : "Demo mode is active. Add COMPANIES_HOUSE_API_KEY to .env.local to switch to live Companies House data."}
              </p>
            </div>

            <LoginForm />
          </div>

          <div className="mt-5 flex items-center justify-between gap-3 text-[11px] text-ink/45">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 font-semibold text-ppf-mid hover:text-ppf-green"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              Back to website
            </Link>
            <Link
              href="/admin"
              className="hover:text-ppf-green"
            >
              CMS admin
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
