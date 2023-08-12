module.exports = {
  root: true,
  parser: "@typescript-eslint/parser",
  parserOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
  },
  plugins: [
    "@typescript-eslint",
    "jsx-a11y",
    "sonarjs",
    "unicorn",
  ],
  extends: [
    "eslint:all",
    "plugin:@typescript-eslint/recommended",
    "plugin:react/recommended",
    "plugin:react-hooks/recommended",
    "plugin:jsx-a11y/strict",
    "plugin:unicorn/recommended",
    "plugin:sonarjs/recommended",
    "plugin:no-unsanitized/DOM",
  ],
  rules: {
    "array-element-newline": "off",
    camelcase: "off",
    "capitalized-comments": "off",
    "comma-dangle": "off",
    "dot-location": "off",
    "func-style": "off",
    "func-name-matching": "off",
    "function-call-argument-newline": "off",
    "function-paren-newline": "off",
    "id-length": "off",
    indent: "off",
    "line-comment-position": "off",
    "max-len": "off",
    "max-lines": "off",
    "max-lines-per-function": "off", // Reconsider later
    "max-statements": "off", // Reconsider later
    "multiline-comment-style": "off",
    "multiline-ternary": "off",
    "no-inline-comments": "off",
    "no-shadow": "off", // False positive found
    "no-ternary": "off",
    "no-undefined": "off",
    "no-warning-comments": "off",
    "object-curly-spacing": "off",
    "object-property-newline": "off",
    "one-var": "off",
    "padded-blocks": "off",
    "prefer-destructuring": "off",
    "quote-props": "off",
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
    "unicorn/prevent-abbreviations": "off",
  },
};
