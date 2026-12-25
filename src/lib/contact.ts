/** Where people write to Court Vision: privacy questions, deleting an account, asking for Dime. */
export const CONTACT_EMAIL = "mail@courtvision.dev";

/**
 * The link that starts an email asking for Dime, which is invite-only. Access is given to an
 * account, so the email names it: `account` is the signed-in one's address, and someone signed
 * out is asked for the address they'd sign up with.
 */
export function askForDimeLink(account?: string | null): string {
  const body = [
    "Hi,",
    "",
    "I'd like to try Dime on Court Vision.",
    "",
    account ? `My account: ${account}` : "The email address of my account, or the one I'd sign up with: ",
  ].join("\r\n");
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Access to Dime")}&body=${encodeURIComponent(body)}`;
}
