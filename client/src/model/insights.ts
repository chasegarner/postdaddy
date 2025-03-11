import { z } from "zod";

export const wordFrequencySchema = z.object({
  word: z.string(),
  frequency: z.number(),
});
export type WordFrequency = z.infer<typeof wordFrequencySchema>;

const topTitleDataSchema = z.object({
  score: z.number(),
  title: z.string(),
  permalink: z.string(),
  src: z.string().nullable(),
  nsfw: z.boolean(),
  comment_count: z.number(),
});

export const topTitleDataWithAuthorSchema = topTitleDataSchema.extend({
  author: z.string(),
  subreddit: z.string(),
});
export type TopTitleDataWithAuthor = z.infer<
  typeof topTitleDataWithAuthorSchema
>;

export const subredditMediaDataSchema = topTitleDataWithAuthorSchema.extend({
  src: z.string(),
});
export type SubredditMediaData = z.infer<typeof subredditMediaDataSchema>;

const bestTimeLivesSchema = z.object({
  day: z.number(),
  hour: z.number(),
  minute: z.number(),
});
