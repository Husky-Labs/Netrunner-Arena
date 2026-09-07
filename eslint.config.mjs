// @ts-check
import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/.next/**",
      "**/node_modules/**",
      "**/*.generated.ts",
      "**/coverage/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // --- Hard dependency rule (spec §3.3) ---
  // engine: pure rules engine. May not import from ai, web, or anything with I/O.
  {
    files: ["packages/engine/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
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
