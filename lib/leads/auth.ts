import config from "@payload-config";
import { getPayload } from "payload";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

export type LeadUser = {
  id: number;
  email: string;
  name: string | null;
  role: "admin" | "editor";
};

export const getLeadUser = cache(async (): Promise<LeadUser | null> => {
  const requestHeaders = await headers();
  try {
    const payload = await getPayload({ config });
    const { user } = await payload.auth({
      headers: requestHeaders as unknown as Headers,
    });
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      name:
        typeof (user as { name?: unknown }).name === "string"
          ? ((user as { name?: string }).name ?? null)
          : null,
      role:
        (user as { role?: string }).role === "admin" ? "admin" : "editor",
    };
  } catch (error) {
    console.warn("Unable to resolve lead dashboard user:", error);
    return null;
  }
});

export async function requireLeadUser(): Promise<LeadUser> {
  const user = await getLeadUser();
  if (!user) {
    redirect("/leads-signin");
  }
  return user;
}
