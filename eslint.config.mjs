import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

const config = [
  ...nextCoreWebVitals,
  {
    ignores: [".claude/**", "packages/core/src/types/generated/**", "packages/core/src/lib/generated/**", "src/lib/cv-terminal/cv_terminal.*"],
  },
  {
    rules: {
      "react-hooks/immutability": "off",
      "react-hooks/preserve-manual-memoization": "off",
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
  {
    // What a gesture hands back (react-native-worklets) has to be a function with a name of its own: of `Keyboard.dismiss`
    // the phone copies `Keyboard` to the thread of its gestures, which it can't, and the app closes there. No type,
    // test or browser shows it.
    files: ["mobile/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.name='scheduleOnRN'] > MemberExpression.arguments:first-child",
          message: "Give it a function of its own (const hide = () => Keyboard.dismiss()): an object's method closes the app on a phone.",
        },
      ],
    },
  },
  {
    // The browser loads @sentry/nextjs lazily (src/lib/report-error.ts): one
    // static import of it in client code puts the whole SDK back in every
    // route's first load. Type imports cost nothing.
    files: ["{src,packages/core/src}/**/*.{ts,tsx}"],
    ignores: ["src/lib/sentry-client.ts", "src/instrumentation.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@sentry/nextjs",
              message: "Report through captureError/recordBreadcrumb from @/lib/report-error.",
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
];

export default config;
