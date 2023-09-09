import * as Yup from "yup";

declare module "yup" {
  interface StringSchema<TType, TContext, TDefault, TFlags> {
    containsAny(requiredWords: string[]): this;
    containsNone(requiredWords: string[]): this;
    urlStartsWithOneOf(requiredPrefixes: string[]): this;
    matchesAtLeastOneRegex(regexes: string[]): this;
    matchesAllRegexes(regexes: string[]): this;
    excludeUrls(disallowedPrefixes: string[]): this;
    isAllowed(test: boolean, errorMessage: string): this;
    requiredConditionally(test: boolean, errorMessage: string): this;
    mustBeEmptyIf(test: boolean, errorMessage: string): this;
  }

  interface BooleanSchema<TType, TContext, TDefault, TFlags> {
    isInvalidIf(test: (value: boolean) => boolean, errorMessage: string): this;
  }

  interface NumberSchema<TType, TContext, TDefault, TFlags> {
    undefinedAllowedButInvalid(): this;
  }
}

export default Yup;
