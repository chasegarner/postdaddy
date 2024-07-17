"use strict";

module.exports = {
  env: {
    browser: true,
    es2021: true,
  },
  extends: [
    "eslint:all",
    "plugin:@typescript-eslint/recommended",
    "plugin:tailwindcss/recommended",
    "plugin:unicorn/recommended",
    "plugin:sonarjs/recommended-legacy",
    "plugin:react-hooks/recommended",
  ],
  overrides: [
    {
      env: {
        node: true,
      },
      files: [
        ".eslintrc.{js,cjs}",
        "astro.config.js",
        "prettier.config.js",
        "tailwind.config.cjs",
      ],
      parserOptions: {
        sourceType: "script",
      },
    },
    {
      // Define the configuration for `.astro` file.
      files: ["*.astro"],
      extends: ["plugin:astro/all", "plugin:astro/jsx-a11y-strict"],
      // Allows Astro components to be parsed.
      parser: "astro-eslint-parser",
      // Parse the script in `.astro` as TypeScript by adding the following configuration.
      // It's the setting you need when using TypeScript.
      parserOptions: {
        parser: "@typescript-eslint/parser",
        extraFileExtensions: [".astro"],
      },
      rules: {
        // override/add rules settings here, such as:
        // "astro/no-set-html-directive": "error"
        "astro/prefer-class-list-directive": "off",
      },
    },
    {
      files: ["*.jsx", "*.tsx"],
      extends: ["plugin:react/all", "plugin:jsx-a11y/strict"],
      plugins: ["react"],
      rules: {
        "react/forbid-component-props": "off",
        "react/hook-use-state": "off", // False positives
        "react/jsx-child-element-spacing": "off",
        "react/jsx-filename-extension": "off",
        "react/jsx-indent": "off",
        "react/jsx-indent-props": "off",
        "react/jsx-max-depth": "off", // Reconsider later
        "react/jsx-max-props-per-line": "off",
        "react/jsx-newline": "off",
        "react/jsx-no-bind": "off",
        "react/jsx-no-leaked-render": "off",
        "react/jsx-no-literals": "off",
        "react/jsx-one-expression-per-line": "off",
        "react/jsx-props-no-spreading": "off",
        "react/no-multi-comp": "off",
        "react/jsx-sort-props": "off",
        "react/jsx-uses-react": "off",
        "react/react-in-jsx-scope": "off",
        "react/require-default-props": "off",
      },
    },
  ],
  parser: "@typescript-eslint/parser",
  parserOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
  },
  plugins: ["@typescript-eslint", "jsx-a11y", "unicorn", "sonarjs"],
  ignorePatterns: ["src/env.d.ts"],
  rules: {
    "array-element-newline": "off",
    camelcase: "off",
    "capitalized-comments": "off",
    "comma-dangle": "off",
    "func-style": "off",
    "func-name-matching": "off",
    "function-call-argument-newline": "off",
    "function-paren-newline": "off",
    "id-length": "off",
    indent: "off",
    "init-declarations": "off",
    "line-comment-position": "off",
    "max-len": "off",
    "max-lines": "off",
    "max-lines-per-function": "off", // Reconsider later
    "max-statements": "off", // Reconsider later
    "multiline-comment-style": "off",
    "multiline-ternary": "off",
    "no-inline-comments": "off",
    "no-magic-numbers": "off",
    "no-shadow": "off", // False positive found
    "no-ternary": "off",
    "no-undefined": "off",
    "no-warning-comments": "off",
    "no-use-before-define": "off",
    "object-curly-spacing": "off",
    "object-property-newline": "off",
    "one-var": "off",
    "padded-blocks": "off",
    "prefer-destructuring": "off",
    "quote-props": "off",
    "sonarjs/no-duplicate-string": "off", // Issues with Tailwind
    "sort-imports": "off", // Strongly reconsider later
    "sort-keys": "off", // Strongly reconsider later
    "space-before-function-paren": "off",
    "unicorn/filename-case": [
      "error",
      {
        cases: {
          kebabCase: true,
          pascalCase: true,
        },
      },
    ],
    "unicorn/no-null": "off",
    "unicorn/no-useless-undefined": "off", // Sometimes conflicts with consistent-return
    "unicorn/prevent-abbreviations": "off",
  },
};
