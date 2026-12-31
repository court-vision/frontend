import { describe, expect, test } from "bun:test";
import { WRITE_BLOCKED_COPY, type WriteBlockedReason } from "@cv/core/types/lineup-editor";
import { GUEST_BLOCK, isReadOnly, sendBlock } from "@cv/core/lib/send-block";

describe("why nothing staged can be sent", () => {
  test("a guest is told what an account is for, with the way to one", () => {
    expect(GUEST_BLOCK).toMatchObject({ title: "Read only", door: { label: "Make an account", href: "/sign-up" } });
  });

  test("a team without ESPN cookies is read only, and its own page is where they go", () => {
    expect(sendBlock("no_credentials", 5)).toEqual({
      title: "Read only",
      why: WRITE_BLOCKED_COPY.no_credentials,
      door: { label: "Connect ESPN", href: "/account?t=5" },
    });
    expect(sendBlock("no_credentials", null).door?.href).toBe("/account");
  });

  test("a reason the user has to settle in Account is read only, with the way there", () => {
    for (const reason of ["not_team_owner", "team_id_unresolved"] as const) {
      expect(isReadOnly(reason)).toBe(true);
      expect(sendBlock(reason, 5)).toMatchObject({ title: "Read only", door: { label: "Open Account", href: "/account?t=5" } });
    }
  });

  test("a sport nothing is sent for yet is read only, and no setting changes that", () => {
    expect(isReadOnly("sport_not_supported")).toBe(true);
    expect(sendBlock("sport_not_supported", 5)).toMatchObject({ title: "Read only", door: null });
  });

  test("every reason says its own sentence, never the stand-in for one nobody knows", () => {
    const unknown = sendBlock(null, 5).why;
    for (const reason of Object.keys(WRITE_BLOCKED_COPY) as WriteBlockedReason[]) {
      expect(sendBlock(reason, 5).why).toBe(WRITE_BLOCKED_COPY[reason]);
      expect(sendBlock(reason, 5).why).not.toBe(unknown);
    }
  });

  test("what passes on its own isn't called read only, and offers no way past it", () => {
    for (const reason of ["writes_disabled", "no_scoring_period", null] as const) {
      expect(isReadOnly(reason)).toBe(false);
      expect(sendBlock(reason, 5)).toMatchObject({ title: "Can't send now", door: null });
    }
  });
});
