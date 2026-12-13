import type { UIFieldServerProps } from "payload";
import { ResendInviteButtonClient } from "./ResendInviteButtonClient";

export function ResendInviteField({ data, id, req }: UIFieldServerProps) {
  if (req?.user?.role !== "admin" || !id || data?.inviteStatus !== "pending") {
    return null;
  }

  return (
    <ResendInviteButtonClient
      userId={id}
      email={typeof data?.email === "string" ? data.email : ""}
    />
  );
}
