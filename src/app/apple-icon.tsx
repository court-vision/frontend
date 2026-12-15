import { appIcon } from "./_icons/app-icon";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** The iPhone and iPad Home Screen icon: full bleed, since iOS rounds the corners itself (a transparent corner
 *  would show black). */
export default function AppleIcon() {
  return appIcon({ size: 180, rounded: false, glyph: 280 / 512 });
}
