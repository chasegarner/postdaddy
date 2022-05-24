import * as Yup from "yup";

declare module "yup" {
  interface StringSchema<TType, TContext, TDefault, TFlags> {
    containsAll(requiredWords: string[]): this;
    containsNone(requiredWords: string[]): this;
    urlStartsWithOneOf(requiredPrefixes: string[]): this;
    matchesAllRegexes(regexes: string[]): this;
    excludeUrls(disallowedPrefixes: string[]): this;
  }
}

export default Yup;
