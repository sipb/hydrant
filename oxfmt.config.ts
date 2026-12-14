import { defineConfig } from "oxfmt";

// uses .editorconfig by default, no need to customize much
export default defineConfig({
  ignorePatterns: ["public/*"],
  sortImports: {
    newlinesBetween: true,
    customGroups: [
      {
        groupName: "react-libs",
        elementNamePattern: [
          "react",
          "react/**",
          "react-dom",
          "react-dom/**",
          "react-router",
          "react-router/**",
        ],
      },
      {
        groupName: "ui",
        elementNamePattern: ["@chakra-ui/**"],
      },
      {
        groupName: "ui-local",
        elementNamePattern: ["**/components/ui/**", "./ui/**"],
      },
      {
        groupName: "icons",
        elementNamePattern: ["react-icons", "react-icons/**"],
      },
      {
        groupName: "assets",
        elementNamePattern: ["**/assets/**"],
      },
    ],
    groups: [
      "react-libs",
      "ui",
      { newlinesBetween: false },
      "ui-local",
      "icons",
      ["type-builtin", "type-external", "value-builtin", "value-external"],
      [
        "type-parent",
        "type-sibling",
        "type-index",
        "value-parent",
        "value-sibling",
        "value-index",
      ],
      "assets",
      "style",
      "unknown",
    ],
  },
  sortPackageJson: { sortScripts: true },
});
