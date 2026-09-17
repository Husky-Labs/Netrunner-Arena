// @ts-check
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

// Every package is used only through its entry point (package.json
// "exports"), never by reaching into another package's files.
const PACKAGE_BOUNDARY = {
  group: ["@netrunner/*/*", "**/packages/*/src/**", "**/apps/web/**"],
  message: "Import another package through its entry point (e.g. \"@netrunner/engine\"), not its files.",
};

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/.next/**",
      "**/out/**",
      "**/node_modules/**",
      "**/*.generated.ts",
      "**/coverage/**",
      "**/playwright-report/**",
      "**/test-results/**",
      "**/next-env.d.ts",
      // Standalone design prototypes: plain browser scripts outside the app.
      "apps/web/public/prototypes/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // `const { dropped, ...kept } = obj` is how a field gets left out of a copy.
      "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true }],
      "no-restricted-imports": ["error", { patterns: [PACKAGE_BOUNDARY] }],
    },
  },
  // Type-aware checks on the shipped code: a `switch` over a union (an
  // `Action`, an `Effect`, a prompt kind) must handle every member, so adding
  // a member points at each place that needs a case.
  {
    files: ["packages/*/src/**/*.ts", "apps/web/{app,components,lib}/**/*.{ts,tsx}"],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      "@typescript-eslint/switch-exhaustiveness-check": ["error", { considerDefaultExhaustiveForUnions: true }],
    },
  },
  // apps/web: React/Next in the browser — needs DOM globals and JSX parsing,
  // and TS's own unused-vars checking already covers what no-undef would.
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      "no-undef": "off",
    },
  },
  // --- Hard dependency rule (spec §3.3) ---
  // engine: pure rules engine. May not import from ai, web, or anything with I/O.
  {
    files: ["packages/engine/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            PACKAGE_BOUNDARY,
            {
              group: ["@netrunner/ai", "@netrunner/ai/*", "@netrunner/web", "@netrunner/web/*"],
              message: "packages/engine must not depend on ai or web (spec §3.3).",
            },
            {
              group: ["react", "react-dom", "next", "next/*"],
              message: "packages/engine must have zero UI/DOM dependencies (spec §3.3).",
            },
          ],
        },
      ],
    },
  },
  // ai: heuristic bot. Depends on engine only — may not import web.
  {
    files: ["packages/ai/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            PACKAGE_BOUNDARY,
            {
              group: ["@netrunner/web", "@netrunner/web/*"],
              message: "packages/ai must not depend on web (spec §3.3).",
            },
          ],
        },
      ],
    },
  },
);
