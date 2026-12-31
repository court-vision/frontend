/** The small parts of a sign-in that are only text. Pure, so they test without a phone. */

export interface Kept {
  key: string;
  userId: string;
}

/** Base64 as an address can carry it: RFC 4648's other alphabet, without the padding. */
export const urlSafe = (base64: string): string => base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** A secret out of random bytes: 32 of them are the 43 characters the server asks for at least. */
export const secretOf = (bytes: Uint8Array): string => urlSafe(btoa(String.fromCharCode(...bytes)));

/** What the Keychain held, or null when it isn't a session. */
export function keptSession(text: string | null): Kept | null {
  if (!text) return null;
  try {
    const { key, userId } = JSON.parse(text) as Partial<Kept>;
    return typeof key === "string" && key && typeof userId === "string" && userId ? { key, userId } : null;
  } catch {
    return null;
  }
}
