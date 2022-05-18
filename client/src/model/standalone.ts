import * as Yup from "yup";
import {
  getCurrentHour,
  getCurrentMinute,
  getToday,
  isToday,
} from "../utilities/date";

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
  "i"
);

export const createStandalonePostSchema = (timezone: string | undefined) =>
  Yup.object().shape({
    type: Yup.string().oneOf(["text", "link", "image"]),
    title: Yup.string()
      .trim()
      .min(5, "Post titles must be at least 5 characters long.")
      .max(300, "Post titles cannot be longer than 300 characters.")
      .required("Posts must have a title."),
    link: Yup.string()
      .trim()
      .when("type", {
        is: "link",
        then: (schema) =>
          schema
            .matches(urlRegex, "Links must be a valid URL")
            .required("Link posts must specify a link."),
      }),
    imageLink: Yup.string().when("type", {
      is: "image",
      then: (schema) => schema.url().required(),
    }),
    subreddit: Yup.string()
      .trim()
      .min(3, "Subreddit names must be longer than 3 characters.")
      .max(61, "Subreddit names cannot be longer than 61 characters.")
      .required("Subreddit is required."),
    nsfw: Yup.boolean().required(),
    spoilers: Yup.boolean().required(),
    originalContent: Yup.boolean().required(),
    repliesToInbox: Yup.boolean().required(),
    account: Yup.string().required(),
    day: Yup.date()
      .min(getToday(timezone).toJSDate(), "Day must be today or in the future.")
      .required("A valid date is required."),
    hour: Yup.number()
      .required()
      .max(23)
      .when("day", {
        is: (value: Date | undefined) =>
          value !== undefined && isToday(value, timezone),
        then: (schema) =>
          schema.min(getCurrentHour(timezone), "Time must be in the future."),
        otherwise: (schema) => schema.min(0),
      }),
    minute: Yup.number()
      .required()
      .when(["day", "hour"], {
        is: (day: Date | undefined, hour?: number) =>
          day !== undefined &&
          isToday(day, timezone) &&
          hour === getCurrentHour(timezone),
        then: (schema) => schema.min(getCurrentMinute(timezone) + 10),
      })
      .when(["day", "hour"], {
        is: (day: Date | undefined, hour?: number) =>
          day !== undefined &&
          isToday(day, timezone) &&
          hour === getCurrentHour(timezone) + 1,
        then: (schema) => schema.min(getCurrentMinute(timezone) + 10 - 60),
      }),
    content: Yup.string()
      .trim()
      .when("type", {
        is: "text",
        then: (schema) =>
          schema.min(10, "Post content must be longer than 10 characters."),
      }),
  });

export type CreateStandalonePostSchema = ReturnType<
  typeof createStandalonePostSchema
>;

export interface CreateStandalonePostState
  extends Yup.InferType<ReturnType<typeof createStandalonePostSchema>> {}
