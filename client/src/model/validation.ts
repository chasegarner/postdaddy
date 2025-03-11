import { z } from "zod";

export const redditPostValidationRulesSchema = z.object({
  title_blacklist: z.array(z.string()), // Done
  title_required_words: z.array(z.string()), // Done
  title_min_length: z.number().nullable(), // Done
  title_max_length: z.number().nullable(), // Done
  title_regex_requirements: z.array(z.string()), // Done
  text_enabled: z.boolean(), // Done
  text_body_mode: z.union([
    z.literal("required"),
    z.literal("optional"),
    z.literal("title_only"),
  ]),
  text_body_blacklist: z.array(z.string()), // Done
  text_body_required_words: z.array(z.string()), // Done
  text_body_min_length: z.number().nullable(), // Done
  text_body_max_length: z.number().nullable(), // Done
  text_regex_requirements: z.array(z.string()), // Done
  links_enabled: z.boolean(), // Done
  link_blacklist: z.array(z.string()), // Done
  link_whitelist: z.array(z.string()), // Done
  images_enabled: z.boolean(), // Done
  gifs_enabled: z.boolean(),
  videos_enabled: z.boolean(),
  original_content_enabled: z.boolean(), // Done
  original_content_required: z.boolean(), // Done
  flair_enabled: z.boolean(),
  flair_required: z.boolean(),
  spoilers_enabled: z.boolean(), // Done
  nsfw: z.boolean(),
});
export type RedditPostValidationRules = z.infer<
  typeof redditPostValidationRulesSchema
>;

export const subredditAccessErrorSchema = z.union([
  z.literal("banned"),
  z.literal("private"),
  z.literal("quarantined"),
  z.literal("no_exist"),
  z.literal("user"),
  z.literal("reddit_error"),
  z.literal("other"),
]);
export type SubredditAccessError = z.infer<typeof subredditAccessErrorSchema>;
