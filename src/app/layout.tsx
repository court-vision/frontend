import type { Metadata, Viewport } from "next";

import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Chakra_Petch, Outfit } from "next/font/google";
import { preconnect } from "react-dom";

import { DeskFrame } from "@/components/desk/DeskFrame";
import { deskFontVariables } from "@/components/desk/fonts";
import { API_BASE } from "@/endpoints";
import { QueryProvider } from "@/providers/QueryProvider";
import { NetworkTiming } from "@/providers/NetworkTiming";
import { PageVisits } from "@/providers/PageVisits";
import "./globals.css";

// The wordmark's face (brand/Logo.tsx): Chakra Petch at its boldest, picked 2026-12-20. Outfit is the display
// type of the pages outside the desks (landing, sign-in, notices). Everything else is the desks' Geist (desk/fonts.ts).
const wordmark = Chakra_Petch({
  subsets: ["latin"],
  variable: "--font-wordmark",
  weight: "700",
});

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  weight: ["700", "800"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.courtvision.dev"),
  title: {
    default: "Court Vision",
    template: "%s | Court Vision",
  },
  description:
    "Fantasy basketball for your ESPN league: daily lineups, pickups, live and mock drafts, player scouting, and automations that run while you're away.",
  keywords: [
    "fantasy basketball",
    "fantasy basketball analytics",
    "NBA player rankings",
    "lineup optimizer",
    "fantasy basketball tools",
    "matchup analysis",
    "streaming recommendations",
    "NBA fantasy",
  ],
  authors: [{ name: "Court Vision", url: "https://www.courtvision.dev" }],
  creator: "Court Vision",
  // Added to an iPhone's or iPad's Home Screen, it opens in its own window (manifest.ts) under the name below. The
  // status bar draws over the page, so the desk bar, or the page when it has none, keeps clear of it
  // (desk.module.css: display-mode standalone); its words are white, so light themes lay a band under them.
  appleWebApp: {
    capable: true,
    title: "Court Vision",
    statusBarStyle: "black-translucent",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://www.courtvision.dev",
    siteName: "Court Vision",
    title: "Court Vision – Fantasy Basketball Analytics",
    description:
      "Fantasy basketball for your ESPN league: daily lineups, pickups, live and mock drafts, player scouting, and automations that run while you're away.",
    // The picture is opengraph-image.tsx: the neutral logo on charcoal.
  },
  twitter: {
    card: "summary_large_image",
    title: "Court Vision – Fantasy Basketball Analytics",
    description:
      "Fantasy basketball for your ESPN league: daily lineups, pickups, live and mock drafts, player scouting, and automations that run while you're away.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Extend under the iOS home indicator / notch.
  viewportFit: "cover",
  // Neutral dark, the default desk theme; each theme sets its own color-scheme.
  themeColor: "#1a1b1e",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // A desk's first API call waits on hydration and clerk-js; open the API's
  // connection (DNS, TCP, TLS: 45-80 ms measured 2026-10-13) while that loads.
  // Anonymous because fetchJson's cross-origin requests use the default
  // credentials mode, which the browser serves from its uncredentialed pool.
  preconnect(API_BASE, { crossOrigin: "anonymous" });

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: "Court Vision",
              url: "https://www.courtvision.dev",
              description:
                "Fantasy basketball for your ESPN league: daily lineups, pickups, live and mock drafts, player scouting, an AI assistant in beta, and automations that run while you're away.",
              applicationCategory: "SportsApplication",
              operatingSystem: "Web",
              offers: {
                "@type": "Offer",
                price: "0",
                priceCurrency: "USD",
              },
            }),
          }}
        />
      </head>

      <body className={`${wordmark.variable} ${outfit.variable} ${deskFontVariables}`}>
        <QueryProvider>
          {/* Every page is a desk-framed page: the desks, the landing, sign-in, errors.
              Clerk wraps only the pages that use it: (desk)/layout.tsx. */}
          <DeskFrame>{children}</DeskFrame>
        </QueryProvider>

        <NetworkTiming />
        <PageVisits />
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  );
}
