"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Radar,
  Settings2,
  Users,
  Workflow,
} from "lucide-react";
import { LogoMark } from "@/components/site/logo";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  exact?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  {
    href: "/leads",
    label: "Overview",
    icon: <LayoutDashboard className="h-[17px] w-[17px]" aria-hidden="true" />,
    exact: true,
  },
  {
    href: "/leads/discover",
    label: "Discover",
    icon: <Radar className="h-[17px] w-[17px]" aria-hidden="true" />,
  },
  {
    href: "/leads/directors",
    label: "Directors & PSCs",
    icon: <Users className="h-[17px] w-[17px]" aria-hidden="true" />,
  },
  {
    href: "/leads/pipeline",
    label: "Pipeline",
    icon: <Workflow className="h-[17px] w-[17px]" aria-hidden="true" />,
  },
  {
    href: "/leads/settings",
    label: "Settings",
    icon: <Settings2 className="h-[17px] w-[17px]" aria-hidden="true" />,
  },
];

function isActive(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function DashboardShell({
  user,
  mode,
  children,
}: {
  user: { email: string; name: string | null; role: string };
  mode: "live" | "demo";
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/users/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // Ignore network errors; still send the user to sign in.
    } finally {
      window.location.href = "/leads-signin";
    }
  }

  const modeBadge = (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
        mode === "live"
          ? "border-[#ABEFC6] bg-[#ECFDF3] text-[#067647]"
          : "border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]",
      )}
      title={
        mode === "live"
          ? "COMPANIES_HOUSE_API_KEY is configured — live API requests are enabled."
          : "COMPANIES_HOUSE_API_KEY is not set — sample companies are returned."
      }
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          mode === "live" ? "bg-[#12B76A]" : "bg-[#F79009]",
        )}
        aria-hidden="true"
      />
      {mode === "live" ? "Live API" : "Demo data"}
    </span>
  );

  return (
    <div className="min-h-screen bg-[#F4F5F2] text-ink">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col bg-[#002420] text-[#E8F1EE] lg:flex">
        <div className="px-6 pb-5 pt-6">
          <Link href="/leads" className="flex items-center gap-3">
            <LogoMark variant="light" className="h-9 w-9" />
            <span className="min-w-0">
              <span className="block font-serif text-[17px] leading-tight text-white">
                Private Property Finance
              </span>
              <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.2em] text-[#A7D7CE]">
                Lead Intelligence
              </span>
            </span>
          </Link>
        </div>

        <div className="mx-6 h-px bg-white/10" />

        <nav className="flex-1 px-3 py-5" aria-label="Lead dashboard">
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#A7D7CE]/70">
            Workspace
          </p>
          <ul className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const active = isActive(pathname, item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-[3px] border-l-2 px-3 py-2.5 text-[13px] font-medium transition-colors",
                      active
                        ? "border-[#A7D7CE] bg-white/[0.09] text-white"
                        : "border-transparent text-[#D7E8E2]/75 hover:bg-white/[0.06] hover:text-white",
                    )}
                    aria-current={active ? "page" : undefined}
                  >
                    {item.icon}
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="mt-7 rounded-[4px] border border-white/10 bg-white/[0.04] p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A7D7CE]">
              Signal sources
            </p>
            <ul className="mt-2 space-y-1.5 text-[11px] leading-snug text-[#D7E8E2]/75">
              <li>Advanced company search</li>
              <li>Officers &amp; PSC residency</li>
              <li>Charge watchlist &amp; exit timing</li>
              <li>Accounts category &amp; filing age</li>
            </ul>
          </div>
        </nav>

        <div className="border-t border-white/10 px-5 py-4">
          <p className="text-[10px] leading-relaxed text-[#D7E8E2]/55">
            Internal B2B use only. Honour opt-outs and suppression
            immediately. Companies House data is public; contact details are
            not.
          </p>
          <Link
            href="/"
            className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#A7D7CE] hover:text-white"
          >
            View public website
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </aside>

      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-[#F4F5F2]/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/leads" className="flex items-center gap-2 lg:hidden">
              <LogoMark className="h-8 w-8" />
              <span className="font-serif text-base leading-none text-ppf-green">
                Lead desk
              </span>
            </Link>
            <p className="hidden text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/45 lg:block">
              Companies House lead desk
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {modeBadge}
            <div className="hidden text-right sm:block">
              <p className="max-w-[180px] truncate text-xs font-semibold text-ppf-green">
                {user.name || user.email}
              </p>
              <p className="text-[10px] uppercase tracking-[0.12em] text-ink/45">
                {user.role === "admin" ? "Admin" : "Editor"}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex h-8 items-center gap-1.5 rounded-[3px] border border-line bg-white px-2.5 text-xs font-semibold text-ppf-green transition-colors hover:border-ppf-green/40 hover:bg-ppf-wash disabled:opacity-55"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {loggingOut ? "Signing out…" : "Sign out"}
              </span>
            </button>
          </div>
        </header>

        <nav
          className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line bg-white px-3 py-2 lg:hidden"
          aria-label="Lead dashboard mobile"
        >
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-[3px] px-3 py-1.5 text-xs font-semibold",
                  active
                    ? "bg-ppf-green text-white"
                    : "text-ink/65 hover:bg-ppf-wash hover:text-ppf-green",
                )}
                aria-current={active ? "page" : undefined}
              >
                {item.icon}
                {item.label}
              </Link>
            );
          })}
        </nav>

        <main className="mx-auto w-full max-w-[1380px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
