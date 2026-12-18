import type { ReactNode } from "react";
import { requireLeadUser } from "@/lib/leads/auth";
import { isCompaniesHouseConfigured } from "@/lib/companies-house/client";
import { DashboardShell } from "@/components/leads/dashboard-shell";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function LeadsProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireLeadUser();
  const mode = isCompaniesHouseConfigured() ? "live" : "demo";

  return (
    <DashboardShell
      user={{ email: user.email, name: user.name, role: user.role }}
      mode={mode}
    >
      {children}
    </DashboardShell>
  );
}
