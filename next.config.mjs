import { withSentryConfig } from "@sentry/nextjs";

import { CLERK_JS_VERSION, CLERK_UI_VERSION } from "./src/lib/clerk-scripts.mjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Exact Clerk script URLs instead of the major-only ones, which cost an
  // uncacheable 307 on every page load (see src/lib/clerk-scripts.mjs).
  env: {
    NEXT_PUBLIC_CLERK_JS_VERSION: CLERK_JS_VERSION,
    NEXT_PUBLIC_CLERK_UI_VERSION: CLERK_UI_VERSION,
    // The commit this build is of (Vercel's on deploys, GitHub's in CI): CV AI
    // reads the app map crawled from the same commit
    NEXT_PUBLIC_BUILD_SHA: process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || "",
  },
  // 75 is Next's default; the landing page's desk pictures ask for 90, since
  // small text in a screenshot smears at 75 (src/components/landing/Desks.tsx)
  images: {
    qualities: [75, 90],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      {
        // The push alerts service worker (public/sw.js): never from a cache, so a fixed worker reaches
        // every browser on its next check, and it may load nothing but itself
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

// Source maps upload only when SENTRY_AUTH_TOKEN / SENTRY_ORG / SENTRY_PROJECT
// are set (Vercel); otherwise the wrapper is a no-op at build time.
export default withSentryConfig(nextConfig, {
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: "james-kendrick",

  project: "court-vision",

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // The browser SDK loads lazily with tracing off (src/lib/report-error.ts).
  // The route manifest only names tracing transactions, and Turbopack injects
  // it into instrumentation-client, which runs before hydration on every
  // route; the router-transition hook the build asks for is tracing too.
  routeManifestInjection: false,
  suppressOnRouterTransitionStartWarning: true,

  // Uncomment to route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  // tunnelRoute: "/monitoring",

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },
});
