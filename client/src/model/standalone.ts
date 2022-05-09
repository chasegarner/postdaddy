import * as Yup from "yup";
import {
  getCurrentHour,
  getCurrentMinute,
  getToday,
  isToday,
} from "../utilities/date";

export const CreateStandalonePostSchema = Yup.object().shape({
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
          .url(
            'A valid URL is required for link posts. Must begin with "http://" or "https://".'
          )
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
    .min(getToday(), "Day must be today or in the future.")
    .required("A valid date is required."),
  hour: Yup.number()
    .required()
    .max(23)
    .when("day", {
      is: (value: Date | undefined) => value !== undefined && isToday(value),
      then: (schema) =>
        schema.min(getCurrentHour(), "Time must be in the future."),
      otherwise: (schema) => schema.min(0),
    }),
  minute: Yup.number()
    .required()
    .when(["day", "hour"], {
      is: (day: Date | undefined, hour?: number) =>
        day !== undefined && isToday(day) && hour === getCurrentHour(),
      then: (schema) => schema.min(getCurrentMinute() + 10),
    })
    .when(["day", "hour"], {
      is: (day: Date | undefined, hour?: number) =>
        day !== undefined && isToday(day) && hour === getCurrentHour() + 1,
      then: (schema) => schema.min(getCurrentMinute() + 10 - 60),
    }),
  content: Yup.string()
    .trim()
    .when("type", {
      is: "text",
      then: (schema) =>
        schema
          .min(10, "Post content must be longer than 10 characters.")
          .required("Content posts must specify post content."),
    }),
});

export interface CreateStandalonePostState
  extends Yup.InferType<typeof CreateStandalonePostSchema> {}
