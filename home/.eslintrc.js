module.exports = {
  root: true,
  parser: "@typescript-eslint/parser",
  plugins: [
    "@typescript-eslint",
    "jsx-a11y",
    "jest",
    "immutable",
    "no-loops",
    "this",
    "sonarjs",
  ],
  extends: [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended",
    "plugin:react/recommended",
    "plugin:react-hooks/recommended",
    "plugin:jsx-a11y/strict",
    "plugin:unicorn/all",
    "plugin:jest/recommended",
    "plugin:jest/style",
    "plugin:import/recommended",
    "plugin:import/typescript",
    "plugin:sonarjs/recommended",
    "plugin:no-unsanitized/DOM",
  ],
  rules: {
    "immutable/no-let": 2,
    "immutable/no-this": 2,
    "immutable/no-mutation": 2,
    "no-param-reassign": ["error"],
    "@typescript-eslint/no-unused-vars": [
      "warn",
      {
        argsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
        caughtErrorsIgnorePattern: "^_",
      },
    ],
    "unicorn/empty-brace-spaces": ["off"],
    "unicorn/filename-case": ["off"],
    "unicorn/prevent-abbreviations": [
      "error",
      {
        replacements: {
          ref: {
            reference: false,
          },
        },
        allowList: {
          Props: true,
          props: true,
        },
      },
    ],
    "no-loops/no-loops": 2,
    "this/no-this": 2,
  },
};
