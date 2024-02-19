/* eslint immutable/no-this: 0 -- Yup uses a class; must use "this"*/
/* eslint no-invalid-this: 0 -- False positive with "this" in Yup */
/* eslint unicorn/no-thenable: 0 -- False positives since Yup uses "then" as a method name */

import * as Yup from "yup";
import {
  getCurrentHour,
  getCurrentMinute,
  getToday,
  isToday,
} from "../utilities/date";
import { RedditPostValidationRules } from "./validation";
import { LinkFlair } from "../api/subreddits";

function escapeRegExp(value: string) {
  return value.replaceAll(/[$()*+.?[\\\]^{|}]/g, "\\$&"); // $& means the whole matched string
}

function sanitize(value: string) {
  return escapeRegExp(value.toLowerCase());
}

Yup.addMethod(
  Yup.StringSchema,
  "containsAny",
  function containsAny(requiredWords: string[]) {
    return this.test(
      "containsAny",
      `Per subreddit rules, must contain at least one of the following words: ${requiredWords.join(
        ", ",
      )}`,
      (value, context) =>
        requiredWords.length === 0 ||
        requiredWords.some((word: string) => contains(word, value as string)),
    );
  },
);

Yup.addMethod(
  Yup.StringSchema,
  "isAllowed",
  function isAllowed(test: boolean, errorMessage: string) {
    return this.test(
      "isAllowed",
      errorMessage,
      (value, context) => test === true,
    );
  },
);

Yup.addMethod(
  Yup.StringSchema,
  "requiredConditionally",
  function requiredConditionally(test: boolean, errorMessage: string) {
    return this.test(
      "requiredConditionally",
      errorMessage,
      (value, context) => {
        const isDefined = value !== null && value != undefined && value != "";
        return (test === true && isDefined) || test === false;
      },
    );
  },
);

Yup.addMethod(
  Yup.StringSchema,
  "mustBeEmptyIf",
  function mustBeEmptyIf(test: boolean, errorMessage: string) {
    return this.test(
      "mustBeEmptyIf",
      errorMessage,
      (value, context) =>
        (test === true &&
          (value === null || value === undefined || value === "")) ||
        test === false,
    );
  },
);

Yup.addMethod(
  Yup.BooleanSchema,
  "isInvalidIf",
  function isInvalidIf(
    test: (value: boolean) => boolean,
    errorMessage: string,
  ) {
    return this.test(
      "isInvalidIf",
      errorMessage,
      (value, context) => !(test(value ?? false) === true),
    );
  },
);

Yup.addMethod(
  Yup.StringSchema,
  "containsNone",
  function containsNone(requiredWords: string[]) {
    return this.test(
      "containsNone",
      `Per subreddit rules, must contain none of the following words: ${requiredWords.join(
        ", ",
      )}`,
      (value, context) =>
        requiredWords.every((word: string) => !contains(word, value as string)),
    );
  },
);

Yup.addMethod(
  Yup.StringSchema,
  "urlStartsWithOneOf",
  function urlStartsWithOneOf(approvedBaseUrls: string[]) {
    if (approvedBaseUrls.length === 0) {
      return this;
    }
    return this.test(
      "urlStartsWithOneOf",
      `Per subreddit rules, submissions must be from one of the following URLs: ${approvedBaseUrls.join(
        ", ",
      )}`,
      (value, context) =>
        value === undefined
          ? true
          : approvedBaseUrls.some((baseUrl: string) =>
              testUrlMembership(value ?? "", baseUrl),
            ),
    );
  },
);

Yup.addMethod(
  Yup.StringSchema,
  "excludeUrls",
  function excludeUrls(disallowedBaseUrls: string[]) {
    if (disallowedBaseUrls.length === 0) {
      return this;
    }
    return this.test(
      "excludeUrls",
      `Per subreddit rules, submissions cannot be from the following URLs: ${disallowedBaseUrls.join(
        ", ",
      )}`,
      (value, context) =>
        value === undefined
          ? true
          : !disallowedBaseUrls.some((baseUrl: string) =>
              testUrlMembership(value ?? "", baseUrl),
            ),
    );
  },
);

function testUrlMembership(url: string, test: string) {
  const sanitizedUrl = url
    .toLowerCase()
    .trim()
    .replace("https://", "")
    .replace("http://", "");
  const urlParts = sanitizedUrl.split("/", 1);
  const hostname = urlParts[0];
  if (hostname) {
    return hostname.localeCompare(test) === 0 || hostname.endsWith(`.${test}`);
  }
  return false;
}

Yup.addMethod(
  Yup.StringSchema,
  "matchesAtLeastOneRegex",
  function matchesAtLeastOneRegex(requiredRegexes: string[]) {
    return this.test(
      "matchesAtLeastOneRegex",
      `Per subreddit rules, content must match one of the following regexes: ${requiredRegexes.join(
        ", ",
      )}`,
      (value, context) => {
        if (requiredRegexes.length === 0) {
          return true;
        }
        return requiredRegexes.some((regex: string) =>
          (value as string).match(regex),
        );
      },
    );
  },
);

Yup.addMethod(
  Yup.StringSchema,
  "matchesAllRegexes",
  function matchesAllRegexes(requiredRegexes: string[]) {
    return this.test(
      "matchesAllRegexes",
      `Per subreddit rules, content must match all of the following regexes: ${requiredRegexes.join(
        ", ",
      )}`,
      (value, context) =>
        requiredRegexes.every((regex: string) =>
          (value as string).match(regex),
        ),
    );
  },
);

// https://gist.github.com/dperini/729294
const urlRegex = new RegExp(
  "^" +
    // protocol identifier (optional)
    // short syntax // still required
    "(?:(?:(?:https?|ftp):)\\/\\/)?" +
    // user:pass BasicAuth (optional)
    "(?:\\S+(?::\\S*)?@)?" +
    "(?:" +
    // IP address exclusion
    // private & local networks
    "(?!(?:10|127)(?:\\.\\d{1,3}){3})" +
    "(?!(?:169\\.254|192\\.168)(?:\\.\\d{1,3}){2})" +
    "(?!172\\.(?:1[6-9]|2\\d|3[0-1])(?:\\.\\d{1,3}){2})" +
    // IP address dotted notation octets
    // excludes loopback network 0.0.0.0
    // excludes reserved space >= 224.0.0.0
    // excludes network & broadcast addresses
    // (first & last IP address of each class)
    "(?:[1-9]\\d?|1\\d\\d|2[01]\\d|22[0-3])" +
    "(?:\\.(?:1?\\d{1,2}|2[0-4]\\d|25[0-5])){2}" +
    "(?:\\.(?:[1-9]\\d?|1\\d\\d|2[0-4]\\d|25[0-4]))" +
    "|" +
    // host & domain names, may end with dot
    // can be replaced by a shortest alternative
    // (?![-_])(?:[-\\w\\u00a1-\\uffff]{0,63}[^-_]\\.)+
    "(?:" +
    "(?:" +
    "[a-z0-9\\u00a1-\\uffff]" +
    "[a-z0-9\\u00a1-\\uffff_-]{0,62}" +
    ")?" +
    "[a-z0-9\\u00a1-\\uffff]\\." +
    ")+" +
    // TLD identifier name, may end with dot
    "(?:[a-z\\u00a1-\\uffff]{2,}\\.?)" +
    ")" +
    // port number (optional)
    "(?::\\d{2,5})?" +
    // resource path (optional)
    "(?:[/?#]\\S*)?" +
    "$",
  "i",
);

Yup.addMethod(
  Yup.NumberSchema,
  "undefinedAllowedButInvalid",
  function undefinedAllowedButInvalid() {
    return this.test(
      "undefinedAllowedButInvalid",
      "Time is required",
      (value, context) => value !== undefined,
    );
  },
);

function createTitleShape(rules: RedditPostValidationRules | undefined) {
  const titleMinLength = rules?.title_min_length ?? 1;
  const titleMaxLength = rules?.title_max_length ?? 300;

  return Yup.string()
    .trim()
    .min(
      titleMinLength,
      `Post titles must be at least ${titleMinLength} characters long.`,
    )
    .max(
      titleMaxLength,
      `Post titles cannot be longer than ${titleMaxLength} characters.`,
    )
    .containsAny(rules?.title_required_words ?? [])
    .containsNone(rules?.title_blacklist ?? [])
    .matchesAtLeastOneRegex(rules?.title_regex_requirements ?? [])
    .required("Posts must have a title.");
}

function createTextShape(rules: RedditPostValidationRules | undefined) {
  const textMinLength = rules?.text_body_min_length ?? 0;
  const textMaxLength = rules?.text_body_max_length ?? 40_000;

  return Yup.string()
    .trim()
    .when("type", {
      is: "text",
      then: (schema) =>
        schema
          .default("")
          .requiredConditionally(
            rules?.text_body_mode === "required",
            "Body text is required on this subreddit.",
          )
          .isAllowed(
            rules?.text_enabled ?? true,
            "Text posts are not allowed on this subreddit.",
          )
          .mustBeEmptyIf(
            rules?.text_body_mode === "title_only",
            "Body text is not allowed on this subreddit.",
          )
          .min(
            textMinLength,
            `Content must be ${textMinLength} characters minimum.`,
          )
          .max(
            textMaxLength,
            `Content can be a maximum of ${textMaxLength} characters.`,
          )
          .containsAny(rules?.text_body_required_words ?? [])
          .containsNone(rules?.text_body_blacklist ?? [])
          .matchesAtLeastOneRegex(rules?.text_regex_requirements ?? []),
    });
}

function createLinkShape(rules: RedditPostValidationRules | undefined) {
  return Yup.string()
    .trim()
    .when("type", {
      is: "link",
      then: (schema) =>
        schema
          .isAllowed(
            rules?.links_enabled ?? true,
            "Link posts are not allowed on this subreddit.",
          )
          .matches(urlRegex, "Links must be a valid URL")
          .requiredConditionally(
            rules?.links_enabled ?? true,
            "Link posts must specify a link.",
          )
          .urlStartsWithOneOf(rules?.link_whitelist ?? [])
          .excludeUrls(rules?.link_blacklist ?? []),
    });
}

function createFileIdShape(rules: RedditPostValidationRules | undefined) {
  return Yup.string().when("type", {
    is: "media",
    then: (schema) =>
      schema
        .isAllowed(
          rules?.links_enabled ?? true,
          "Media posts are not allowed on this subreddit.",
        )
        .requiredConditionally(
          rules?.links_enabled ?? true,
          "Content must be selected for a media post.",
        ),
  });
}

function createSubredditShape() {
  return Yup.string()
    .trim()
    .min(3, "Subreddit names must be longer than 3 characters.")
    .max(61, "Subreddit names cannot be longer than 61 characters.")
    .required("Subreddit is required.");
}

function createSpoilersShape(rules: RedditPostValidationRules | undefined) {
  return Yup.boolean()
    .required()
    .isInvalidIf(
      (value) => rules?.spoilers_enabled === false && value === true,
      "The Spoilers tag is not enabled for this subreddit.",
    );
}

function createOriginalContentShape(
  rules: RedditPostValidationRules | undefined,
) {
  return Yup.boolean()
    .required()
    .isInvalidIf(
      (value) => rules?.original_content_enabled === false && value === true,
      "The Original Content tag is not enabled for this subreddit.",
    )
    .isInvalidIf(
      (value) => rules?.original_content_required === true && value === false,
      "The Original Content tag is required for this subreddit.",
    );
}

function createDayShape(timezone: string | undefined) {
  return Yup.date()
    .min(getToday(timezone).toJSDate(), "Day must be today or in the future.")
    .required("A valid date is required.");
}

function createHourShape(timezone: string | undefined) {
  return Yup.number()
    .undefinedAllowedButInvalid()
    .max(23)
    .when("day", {
      is: (value: Date | undefined) =>
        value !== undefined && isToday(value, timezone),
      then: (schema) =>
        schema.min(getCurrentHour(timezone), "Time must be in the future."),
      otherwise: (schema) => schema.min(0),
    });
}

function createMinuteShape(timezone: string | undefined) {
  return (
    Yup.number()
      .undefinedAllowedButInvalid()
      // This case handles if the time selected is within the current hour
      .when(["day", "hour"], {
        is: (day: Date | undefined, hour?: number) =>
          day !== undefined &&
          isToday(day, timezone) &&
          hour === getCurrentHour(timezone),
        then: (schema) => {
          return schema.test({
            name: "is-valid-minute",
            test: function (value) {
              if (value === undefined) {
                return true;
              }

              const { path, createError } = this;
              const currentMinute = getCurrentMinute(timezone);
              const minMinuteForAdvance = currentMinute + 3;
              const minMinuteForFuture = currentMinute + 1;

              if (value < minMinuteForFuture) {
                return createError({
                  path,
                  message: "Time must be in the future.",
                });
              }

              if (value < minMinuteForAdvance) {
                return createError({
                  path,
                  message:
                    "Posts must be scheduled at least 2 minutes in advance.",
                });
              }

              return true;
            },
          });
        },
      })
      // This case handles whether the time selected is within the next hour but doesn't meet the scheduling time requirement
      .when(["day", "hour"], {
        is: (day: Date | undefined, hour?: number) =>
          day !== undefined &&
          isToday(day, timezone) &&
          hour === getCurrentHour(timezone) + 1,
        then: (schema) =>
          schema.min(
            getCurrentMinute(timezone) + 3 - 60,
            "Posts must be scheduled at least 2 minutes in advance.",
          ),
      })
  );
}

function createFlairShape(
  rules: RedditPostValidationRules | undefined,
  flair: LinkFlair[] | undefined,
) {
  return Yup.string().requiredConditionally(
    (rules?.flair_required && flair !== undefined && flair.length > 0) ?? false,
    "Flair is required on this subreddit.",
  );
}

function createCommentShape() {
  const commentMinLength = 5;
  const commentMaxLength = 10_000;

  return Yup.string()
    .trim()
    .when("addComment", {
      is: true,
      then: (schema) =>
        schema
          .min(
            commentMinLength,
            `Comment must be ${commentMinLength} characters minimum.`,
          )
          .max(
            commentMaxLength,
            `Comment can be a maximum of ${commentMaxLength} characters.`,
          )
          .required(
            "A comment is required when the option to comment is selected.",
          ),
    });
}

function createAutodeletionIntervalInHoursShape() {
  return Yup.number()
    .min(1, "Autodeletion interval cannot be less than 1 hour.")
    .when("postDeletionEnabled", {
      is: true,
      then: (schema) => schema.required(),
    });
}

function createPostDeletionKarmaThresholdEnabledShape() {
  return Yup.boolean().when("postDeletionEnabled", {
    is: true,
    then: (schema) => schema.required(),
  });
}

function createAutodeletionKarmaThresholdShape() {
  return Yup.number()
    .min(1, "Autodeletion karma threshold cannot be less than 1.")
    .when("postDeletionKarmaThresholdEnabled", {
      is: true,
      then: (schema) => schema.required(),
    });
}

export function createFixedPostDataSchema(accounts: string[]) {
  const titleMinLength = 1;
  const titleMaxLength = 300;
  const textMinLength = 0;
  const textMaxLength = 40_000;

  return Yup.object().shape({
    type: Yup.string().oneOf(["text", "link", "media"]),
    account: Yup.string()
      .oneOf(
        accounts,
        "Account is not connected to PostDaddy. Select a connected account.",
      )
      .required("Select an account."),
    title: Yup.string()
      .trim()
      .min(
        titleMinLength,
        `Post titles must be at least ${titleMinLength} characters long.`,
      )
      .max(
        titleMaxLength,
        `Post titles cannot be longer than ${titleMaxLength} characters.`,
      )
      .required("Posts must have a title."),
    // Text, link, and fileId are here instead of createBaseCampaignSchema purely for type inheritance
    // to work properly with Yup-inferred Formik types
    text: Yup.string()
      .trim()
      .when("type", {
        is: "text",
        then: (schema) =>
          schema
            .default("")
            .min(
              textMinLength,
              `Content must be ${textMinLength} characters minimum.`,
            )
            .max(
              textMaxLength,
              `Content can be a maximum of ${textMaxLength} characters.`,
            ),
      }),
    link: Yup.string()
      .trim()
      .when("type", {
        is: "link",
        then: (schema) =>
          schema
            .required("Link posts must specify a link.")
            .matches(urlRegex, "Links must be a valid URL"),
      }),
    fileId: Yup.string().when("type", {
      is: "media",
      then: (schema) =>
        schema.required("Content must be selected for a media post."),
    }),
  });
}

export function createBaseCampaignSchema(accounts: string[]) {
  return createFixedPostDataSchema(accounts).shape({
    nsfw: Yup.boolean().required(),
    spoilers: Yup.boolean().required(),
    originalContent: Yup.boolean().required(),
    repliesToInbox: Yup.boolean().required(),
    addComment: Yup.boolean().required(),
    comment: createCommentShape(),
    postDeletionEnabled: Yup.boolean().required(),
    autodeletionIntervalInHours: createAutodeletionIntervalInHoursShape(),
    postDeletionKarmaThresholdEnabled:
      createPostDeletionKarmaThresholdEnabledShape(),
    autodeletionKarmaThreshold: createAutodeletionKarmaThresholdShape(),
  });
}

export function createCampaignPostSchema(
  accounts: string[],
  timezone: string | undefined,
  rules: RedditPostValidationRules | undefined,
  flair: LinkFlair[] | undefined,
) {
  return createBaseCampaignSchema(accounts).shape({
    title: createTitleShape(rules),
    text: createTextShape(rules),
    link: createLinkShape(rules),
    fileId: createFileIdShape(rules),
    subreddit: createSubredditShape(),
    spoilers: createSpoilersShape(rules),
    originalContent: createOriginalContentShape(rules),
    day: createDayShape(timezone),
    hour: createHourShape(timezone),
    minute: createMinuteShape(timezone),
    flairId: createFlairShape(rules, flair),
  });
}

export const createStandalonePostSchema = (
  accounts: string[],
  timezone: string | undefined,
  rules: RedditPostValidationRules | undefined,
  flair: LinkFlair[] | undefined,
) => {
  return createFixedPostDataSchema(accounts).shape({
    title: createTitleShape(rules),
    text: createTextShape(rules),
    link: createLinkShape(rules),
    fileId: createFileIdShape(rules),
    stagedSubreddit: createSubredditShape(),
    subreddit: createSubredditShape(),
    nsfw: Yup.boolean().required(),
    spoilers: createSpoilersShape(rules),
    originalContent: createOriginalContentShape(rules),
    repliesToInbox: Yup.boolean().required(),
    day: createDayShape(timezone),
    hour: createHourShape(timezone),
    minute: createMinuteShape(timezone),
    addComment: Yup.boolean().required(),
    comment: createCommentShape(),
    postDeletionEnabled: Yup.boolean().required(),
    autodeletionIntervalInHours: createAutodeletionIntervalInHoursShape(),
    postDeletionKarmaThresholdEnabled:
      createPostDeletionKarmaThresholdEnabledShape(),
    autodeletionKarmaThreshold: createAutodeletionKarmaThresholdShape(),
    flairId: createFlairShape(rules, flair),
    existingPostId: Yup.string(),
  });
};

export type FixedPostSchema = ReturnType<typeof createFixedPostDataSchema>;

export interface FixedPostSchemaState extends Yup.InferType<FixedPostSchema> {}

export type CreateStandalonePostSchema = ReturnType<
  typeof createStandalonePostSchema
>;

export interface CreateStandalonePostState
  extends Yup.InferType<CreateStandalonePostSchema> {}

export type BaseCampaignPostSchema = ReturnType<
  typeof createBaseCampaignSchema
>;

export interface BaseCampaignPostState
  extends Yup.InferType<BaseCampaignPostSchema> {}

export type CampaignPostSchema = ReturnType<typeof createCampaignPostSchema>;

export interface CampaignPostState extends Yup.InferType<CampaignPostSchema> {}

function contains(word: string, testValue: string) {
  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Regular_Expressions/Unicode_Property_Escapes
  // https://unicode.org/reports/tr18/#General_Category_Property
  // TODO (PD-4): Use a lookbehind once Safari 16.4 launches
  const startRegex = new RegExp(
    `(?:(?=\\p{P}|\\p{S})|^|\\s|\\p{P}|\\p{S})(${sanitize(word)}).?`,
    "ug",
  );
  const endRegex = new RegExp(`${sanitize(word)}(?:$|\\s|\\p{P}|\\p{S})`, "u");
  const matches = [...testValue.toLowerCase().matchAll(startRegex)];

  for (const match of matches) {
    const capturedWord = match[1]!;
    const lastChar = capturedWord.slice(-1);

    if (/[\p{P}\p{S}]/u.test(lastChar)) {
      return true;
    }
    if (endRegex.test(match[0])) {
      return true;
    }
  }
  return false;
}
