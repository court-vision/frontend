import { ImageResponse } from "next/og";

import { ICON_GROUND, NEUTRAL_MARK, SMALL_MARK_PX, markSvg, type MarkColors } from "@/components/brand/mark";

interface AppIconOptions {
  /** Width and height in px. */
  size: number;
  /** Rounded corners, for places that show the icon as drawn (the tab, a desktop install). Full bleed when false:
   *  iPhone's Home Screen and Android's launchers cut their own shape. */
  rounded: boolean;
  /** The mark's size as a share of the icon. 0.86 fills it; a maskable icon keeps the whole mark inside the
   *  middle 80% circle that every launcher's shape leaves showing. */
  mark: number;
}

/** The mark as an <img> source for an ImageResponse. */
export function markImage(colors: MarkColors, px: number): string {
  return `data:image/svg+xml;base64,${Buffer.from(markSvg(colors, px < SMALL_MARK_PX)).toString("base64")}`;
}

/**
 * The neutral scoreboard mark (brand/mark.ts) on charcoal: the icon outside the app, where no theme applies. One
 * drawing for every icon: the tab's (icon.tsx), the Home Screen's (apple-icon.tsx) and the installed app's
 * (app-icon/).
 */
export function appIcon({ size, rounded, mark }: AppIconOptions) {
  const px = Math.round(size * mark);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: ICON_GROUND,
          borderRadius: rounded ? Math.round((size * 14) / 64) : 0,
        }}
      >
        <img src={markImage(NEUTRAL_MARK, px)} width={px} height={px} alt="" />
      </div>
    ),
    { width: size, height: size }
  );
}
