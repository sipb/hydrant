import { defineConfig } from "oxfmt";

// uses .editorconfig by default, no need to customize much
export default defineConfig({
  ignorePatterns: ["public/*"],
  sortImports: {
    newlinesBetween: true,
    customGroups: [
      {
        groupName: "react-libs",
        elementNamePattern: ["react", "react/**", "react-*", "react-*/**"],
      },
    ],
    groups: [
      "react-libs",
      ["type-builtin", "type-external", "value-builtin", "value-external"],
      [
        "type-parent",
        "type-sibling",
        "type-index",
        "value-parent",
        "value-sibling",
        "value-index",
      ],
      "style",
      "unknown",
    ],
  },
  sortPackageJson: { sortScripts: true },
});
