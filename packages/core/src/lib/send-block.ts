import { writeBlockedCopy, type WriteBlockedReason } from "@cv/core/types/lineup-editor";
import { focusToSearch } from "@cv/core/lib/account";
import { ACCOUNT_DESK } from "@cv/core/desks/desk/routes";

/** Why nothing staged on a team can be sent, and the way past it when the user has one. */
export interface SendBlock {
  /** What this is, in a word or two. */
  title: string;
  why: string;
  door: { label: string; href: string } | null;
}

/** A guest looks at a league without an account (packages/core/src/lib/guest.ts): everything reads, nothing is sent. */
export const GUEST_BLOCK: SendBlock = {
  title: "Read only",
  why: "As a guest you can try moves, but not send them to ESPN.",
  door: { label: "Make an account", href: "/sign-up" },
};

/** These hold until the user changes something; the others pass on their own. */
const READ_ONLY: ReadonlySet<string> = new Set<WriteBlockedReason>([
  "no_credentials",
  "not_team_owner",
  "team_id_unresolved",
  "provider_not_supported",
  "provider_read_only",
  "sport_not_supported",
]);

/** Whether this holds the team read only until the user does something about it. */
export const isReadOnly = (reason: string | null | undefined): boolean => !!reason && READ_ONLY.has(reason);

/** The block for a board that takes no changes, from its `write_blocked_reason`. */
export function sendBlock(reason: string | null | undefined, teamId: number | null): SendBlock {
  const team = teamId != null ? `${ACCOUNT_DESK}?${focusToSearch({ kind: "team", id: teamId })}` : ACCOUNT_DESK;
  const label = reason === "no_credentials" ? "Connect ESPN" : reason === "not_team_owner" || reason === "team_id_unresolved" ? "Open Account" : null;
  return {
    title: isReadOnly(reason) ? "Read only" : "Can't send now",
    why: writeBlockedCopy(reason),
    door: label ? { label, href: team } : null,
  };
}
