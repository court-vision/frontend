import { appIcon } from "./_icons/app-icon";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

/** The tab's icon: the app icon with its corners rounded. */
export default function Icon() {
  return appIcon({ size: 512, rounded: true, glyph: 300 / 512 });
}
