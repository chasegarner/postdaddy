import { z } from "zod";

const teamRoleSchema = z.union([
  z.literal("owner"),
  z.literal("administrator"),
  z.literal("member"),
]);
export type TeamRole = z.infer<typeof teamRoleSchema>;

const contextSchema = z.object({
  name: z.string(),
  id: z.string(),
});
type Context = z.infer<typeof contextSchema>;

export const teamSchema = z.object({
  name: z.string(),
  description: z.string(),
  role: teamRoleSchema,
  id: z.string(),
  contexts: z.array(contextSchema),
});
export type Team = z.infer<typeof teamSchema>;

export const inviteSchema = z.object({
  name: z.string(),
  id: z.string(),
  requestor_name: z.string(),
  requestor_email: z.string(),
  date_invited: z.string(),
});
export type Invite = z.infer<typeof inviteSchema>;

export const subscriptionLimitsSchema = z.object({
  redditAccountConnectionLimit: z.number().nullable(),
  monthlyPostStats: z.object({
    limit: z.number().nullable(),
    scheduled: z.number(),
  }),
});
export type SubscriptionLimits = z.infer<typeof subscriptionLimitsSchema>;

export const redditAccountSchema = z.object({
  username: z.string(),
  avatar: z.string(),
  link_karma: z.number(),
  comment_karma: z.number(),
  is_verified: z.boolean(),
  is_suspended: z.boolean(),
  date_created: z.string(),
  last_updated: z.string(),
  linked: z.boolean(),
});
export type RedditAccount = z.infer<typeof redditAccountSchema>;

export const redgifsAccountSchema = z.object({
  username: z.string(),
  avatar: z.string(),
  url: z.string(),
  verified: z.boolean(),
  expired: z.boolean(),
  authorized: z.boolean(),
});
export type RedgifsAccount = z.infer<typeof redgifsAccountSchema>;

export const tikTokAccountSchema = z.object({
  id: z.string(),
  name: z.string(),
  avatar: z.string(),
  url: z.string(),
  verified: z.boolean(),
  expired: z.boolean(),
  authorized: z.boolean(),
});
export type TikTokAccount = z.infer<typeof tikTokAccountSchema>;

export type ViewMode = "list" | "calendar";

const settingsSchema = z.object({
  color_mode: z.union([
    z.literal("system"),
    z.literal("light"),
    z.literal("dark"),
  ]),
});
export type Settings = z.infer<typeof settingsSchema>;

const timeSettingsSchema = z.object({
  use_24_hour_time: z.boolean(),
  timezone: z.string().nullable(),
  first_day: z.union([z.literal("sunday"), z.literal("monday")]),
});
export type TimeSettings = z.infer<typeof timeSettingsSchema>;

const contentSettingsSchema = z.object({
  show_nsfw_in_autocomplete: z.boolean(),
  censor_nsfw: z.boolean(),
  link_to_old_reddit: z.boolean(),
});
export type ContentSettings = z.infer<typeof contentSettingsSchema>;

export const allSettingsSchema = z.union([
  settingsSchema,
  timeSettingsSchema,
  contentSettingsSchema,
]);
export type AllSettings = z.infer<typeof allSettingsSchema>;

export const thirdPartyUploadProviderSchema = z.union([
  z.literal("imgur"),
  z.literal("redgifs"),
  z.literal("imgvault"),
]);
export type ThirdPartyUploadProvider = z.infer<
  typeof thirdPartyUploadProviderSchema
>;
