import { defineConfig } from "oxlint";

export default defineConfig({
  plugins: ["oxc", "typescript", "react", "unicorn", "import", "jsx-a11y"],
  categories: {
    correctness: "error",
    suspicious: "warn",
    perf: "warn",
  },
  options: {
    typeAware: true,
    typeCheck: true,
    reportUnusedDisableDirectives: "error",
  },
  env: {
    builtin: true,
    es2023: true,
    browser: true,
  },
  ignorePatterns: ["src/components/ui/**", "src/emotion/**"],
  rules: {
    "react/react-in-jsx-scope": "off",
    "import/no-unassigned-import": [
      "error",
      { allow: ["**/*.css", "temporal-polyfill/global"] },
    ],
    "react/only-export-components": ["warn", { allowConstantExport: true }],
    "react/rules-of-hooks": "error",
    "jsx-a11y/no-autofocus": "off",
    "import/consistent-type-specifier-style": ["warn", "prefer-top-level"],
    "import/no-duplicates": "warn",
    // from old eslint config
    "typescript/switch-exhaustiveness-check": "error",
    "typescript/consistent-type-imports": "warn",
    "typescript/consistent-type-exports": "warn",
    "typescript/no-unsafe-assignment": "warn",
    "typescript/no-unsafe-member-access": "warn",
    "typescript/no-deprecated": "warn",
    "typescript/prefer-promise-reject-errors": "warn",
    // TODO: would need json parser, save for later
    "typescript/no-unsafe-return": "off",
  },
  overrides: [
    {
      // react router route modules export these alongside components
      files: ["src/root.tsx", "src/routes/**"],
      rules: {
        "react/only-export-components": [
          "warn",
          {
            allowConstantExport: true,
            allowExportNames: [
              "middleware",
              "clientMiddleware",
              "loader",
              "clientLoader",
              "action",
              "clientAction",
              "headers",
              "handle",
              "links",
              "meta",
              "shouldRevalidate",
            ],
          },
        ],
      },
    },
    {
      files: ["tests/**"],
      env: { vitest: true },
      plugins: ["vitest"],
    },
  ],
});
