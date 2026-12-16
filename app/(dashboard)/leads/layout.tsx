import type { ReactNode } from "react";
import { requireLeadUser } from "@/lib/leads/auth";
import { isCompaniesHouseConfigured } from "@/lib/companies-house/client";
import { DashboardShell } from "@/components/leads/dashboard-shell";

export const dynamic = "force-dynamic";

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
