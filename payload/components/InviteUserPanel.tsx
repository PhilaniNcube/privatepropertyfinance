import type { ServerComponentProps } from "payload";
import { InviteUserPanelClient } from "./InviteUserPanelClient";

export function InviteUserPanel({
  req,
  user,
}: Partial<Pick<ServerComponentProps, "req" | "user">>) {
  const activeUser = req?.user ?? user;
  if (!activeUser || activeUser.role !== "admin") {
    return null;
  }

  return <InviteUserPanelClient />;
}
