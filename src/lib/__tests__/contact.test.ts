import { describe, expect, test } from "bun:test";
import { askForDimeLink, CONTACT_EMAIL } from "@cv/core/lib/contact";

const read = (link: string) => {
  const url = new URL(link);
  return { to: url.pathname, subject: url.searchParams.get("subject"), body: url.searchParams.get("body") ?? "" };
};

describe("asking for Dime by email", () => {
  test("signed in, the email names the account", () => {
    const mail = read(askForDimeLink("wemby+cv@example.com"));
    expect(mail.to).toBe(CONTACT_EMAIL);
    expect(mail.subject).toBe("Access to Dime");
    expect(mail.body).toEndWith("My account: wemby+cv@example.com");
  });

  test("signed out, it asks which address to give access to", () => {
    for (const nobody of [undefined, null, ""]) expect(read(askForDimeLink(nobody)).body).toContain("the one I'd sign up with: ");
  });

  test("spaces are %20: mail apps show a + as it is", () => {
    expect(askForDimeLink("a@example.com")).not.toContain("+");
  });
});
