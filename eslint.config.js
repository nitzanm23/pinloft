/**
 * PinLoft: ESLint config.
 *
 * One config for every workspace: recommended JavaScript and TypeScript rules, plus, for the
 * client, the rules of React hooks and the accessibility rules for JSX (eslint-plugin-jsx-a11y-x,
 * the ESLint community's maintained edition of jsx-a11y, which supports ESLint 10). Prettier
 * handles formatting.
 */

import js from "@eslint/js";
import tseslint from "typescript-eslint";
import jsxA11y from "eslint-plugin-jsx-a11y-x";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import prettier from "eslint-config-prettier";

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/dist-lighthouse/**",
      "**/node_modules/**",
      "client/public/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx,js,mjs}"],
    // Node globals for the server, shared code, tests, scripts, and config files.
    languageOptions: { globals: globals.node },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    // Browser globals only for the client app and its tests.
    files: ["client/src/**/*.{ts,tsx}", "client/tests/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
  },
  { files: ["client/**/*.{ts,tsx}"], ...reactHooks.configs.flat.recommended },
  { files: ["client/**/*.tsx"], ...jsxA11y.configs.recommended },
  prettier,
);
