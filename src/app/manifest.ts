import type { MetadataRoute } from "next";

/** Neutral dark's charcoal, the default theme's and the icon's ground: the installed app's splash and its bars until a desk draws. */
const CHARCOAL = "#1a1b1e";

/**
 * What a phone or a computer needs to install Court Vision as an app (Add to Home Screen on iPhone, Install on
 * Android and desktop Chrome): it opens on the Home desk in its own window, without the browser's bars.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Court Vision",
    short_name: "Court Vision",
    description:
      "Fantasy basketball for your ESPN league: daily lineups, pickups, live and mock drafts, player scouting, and automations that run while you're away.",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    background_color: CHARCOAL,
    theme_color: CHARCOAL,
    categories: ["sports"],
    icons: [
      { src: "/app-icon/192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app-icon/512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app-icon/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
