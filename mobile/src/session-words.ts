/** The small parts of a sign-in that are only text. Pure, so they test without a phone. */

export interface Kept {
  key: string;
  userId: string;
  /** The key can change a team, as the server said last. */
  mayMove: boolean;
}

/** Base64 as an address can carry it: RFC 4648's other alphabet, without the padding. */
export const urlSafe = (base64: string): string => base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** A secret out of random bytes: 32 of them are the 43 characters the server asks for at least. */
export const secretOf = (bytes: Uint8Array): string => urlSafe(btoa(String.fromCharCode(...bytes)));

/** What the Keychain held, or null when it isn't a session. One from before the app made moves doesn't say, and only reads. */
export function keptSession(text: string | null): Kept | null {
  if (!text) return null;
  try {
    const { key, userId, mayMove } = JSON.parse(text) as Partial<Kept>;
    return typeof key === "string" && key && typeof userId === "string" && userId ? { key, userId, mayMove: mayMove === true } : null;
  } catch {
    return null;
  }
}

/** Whether this iOS closes a sign-in sheet on an https address: 17.4 is the first that does. */
export function closesOnLink(version: string): boolean {
  const [major = 0, minor = 0] = version.split(".").map(Number);
  return major > 17 || (major === 17 && minor >= 4);
}

/**
 * Whether iOS wouldn't open the sheet because it doesn't know that the website is ours, which looks like a closed sheet but
 * for what it says: "... is not associated with domain ... using the `webcredentials` service type for ...". That name is
 * Apple's setting, the same in every language.
 */
export const notOurs = (sheet: { type: string; error?: string | null }): boolean => sheet.type !== "success" && !!sheet.error?.includes("webcredentials");
