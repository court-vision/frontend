import { ImageResponse } from "next/og";

/** Midnight's navy, the default theme's: the app icon's ground and the installed app's splash. */
export const ICON_NAVY = "#0f1729";

interface AppIconOptions {
  /** Width and height in px. */
  size: number;
  /** Rounded corners, for places that show the icon as drawn (the tab, a desktop install). Full bleed when false:
   *  iPhone's Home Screen and Android's launchers cut their own shape. */
  rounded: boolean;
  /** The glyph's height as a share of the icon. 300/512 fills the icon; a maskable icon keeps the glyph inside the
   *  middle 80% circle that every launcher's shape leaves showing. */
  glyph: number;
}

/**
 * The wordmark's own initials in Midnight, the default theme: an ink "C" and a sky "V" on navy. One drawing for
 * every icon: the tab's (icon.tsx), the Home Screen's (apple-icon.tsx) and the installed app's (app-icon/).
 */
export function appIcon({ size, rounded, glyph }: AppIconOptions) {
  const px = (n: number) => Math.round((n * size) / 512);
  const fontSize = Math.round(glyph * size);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: ICON_NAVY,
          borderRadius: rounded ? px(112) : 0,
        }}
      >
        <span
          style={{
            display: "flex",
            fontSize,
            fontWeight: 900,
            color: "#e8eef8",
            letterSpacing: Math.round(-fontSize * 0.08),
            lineHeight: 1,
            marginTop: Math.round(fontSize * 0.04),
          }}
        >
          C<span style={{ color: "#5cc8ff" }}>V</span>
        </span>
      </div>
    ),
    { width: size, height: size }
  );
}
