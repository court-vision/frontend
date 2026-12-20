import { Barlow_Semi_Condensed, Berkshire_Swash, Chakra_Petch, Fraunces, Geist, Geist_Mono, Nunito, Space_Grotesk } from "next/font/google";

// The desks' own type: Geist for text, Geist Mono for every number. Shared by
// the (desk) layout and the landing page, which renders a desk frame of its own.
export const deskSans = Geist({ subsets: ["latin"], variable: "--desk-sans", display: "swap" });
export const deskMono = Geist_Mono({ subsets: ["latin"], variable: "--desk-mono", display: "swap" });

// Faces a theme can set as its --desk-sans (desk.module.css): Space Grotesk for
// Chalk, Barlow Semi Condensed for Blacktop, Fraunces (with its soft axis) for
// Harvest and Hearth, Nunito's round ends for Peppermint and Evergreen. None is
// preloaded, so a browser fetches only the one its theme draws with.
export const faceGrotesk = Space_Grotesk({ subsets: ["latin"], variable: "--face-grotesk", display: "swap", preload: false });
export const faceCondensed = Barlow_Semi_Condensed({
  subsets: ["latin"],
  variable: "--face-condensed",
  weight: ["400", "500", "600"],
  display: "swap",
  preload: false,
});

export const faceSerif = Fraunces({
  subsets: ["latin"],
  variable: "--face-serif",
  axes: ["opsz", "SOFT"],
  display: "swap",
  preload: false,
});

export const faceRounded = Nunito({ subsets: ["latin"], variable: "--face-rounded", display: "swap", preload: false });

// A display face, for a theme's --display-face: the names and titles a desk is
// about (desk.module.css, "Display type"), never its text or numbers. Berkshire
// Swash, a storybook swash, for Peppermint and Evergreen. Chakra Petch, the
// wordmark's face, for the Neutral pair (its desk names in the bar too); the
// pair is the default theme, so this one face is preloaded.
export const faceSwash = Berkshire_Swash({ subsets: ["latin"], weight: "400", variable: "--face-swash", display: "swap", preload: false });
export const faceChakra = Chakra_Petch({ subsets: ["latin"], weight: "600", variable: "--face-chakra", display: "swap" });

/** Every desk face's variable, for the element the frame sits in. */
export const deskFontVariables = [deskSans, deskMono, faceGrotesk, faceCondensed, faceSerif, faceRounded, faceSwash, faceChakra].map((f) => f.variable).join(" ");
