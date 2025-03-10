// Maps up with the backend service response

import { z } from "zod";
import { LinkFlair } from "@/api/subreddits";
import { thirdPartyUploadProviderSchema } from "./app-context";

const textContentSchema = z.object({
  type: z.literal("text"),
  text: z.string(),
});
type TextContent = z.infer<typeof textContentSchema>;

const linkContentSchema = z.object({
  type: z.literal("link"),
  link: z.string(),
});
type LinkContent = z.infer<typeof linkContentSchema>;

const mediaFileInfoForDisplaySchema = z.object({
  file_id: z.string(),
  url: z.string(),
  file_type: z.union([
    z.literal("animation"),
    z.literal("image"),
    z.literal("video"),
  ]),
  mime_type: z.string(),
  classification: z.union([
    z.literal("sfw"),
    z.literal("nsfw"),
    z.literal("adult"),
  ]),
});
type MediaFileInfoForDisplay = z.infer<typeof mediaFileInfoForDisplaySchema>;

const mediaContentSchema = z.object({
  type: z.literal("media"),
  info: mediaFileInfoForDisplaySchema,
});
type MediaContent = z.infer<typeof mediaContentSchema>;

const invalidMediaContentSchema = z.object({
  type: z.literal("media"),
  info: z.null(),
});
type InvalidMediaContent = z.infer<typeof invalidMediaContentSchema>;

const postBodyContentsSchema = z.union([
  textContentSchema,
  linkContentSchema,
  mediaContentSchema,
]);
export type PostBodyContents = z.infer<typeof postBodyContentsSchema>;
export type PostBodyContentsUiLayer = PostBodyContents | InvalidMediaContent;

const metadataSchema = z.object({
  id: z.string(),
  date_created: z.string(),
  created_by: z.string(),
  date_updated: z.string(),
  last_updated_by: z.string(),
});
type Metadata = z.infer<typeof metadataSchema>;

const deletionOptionsSchema = z.object({
  interval_in_hours: z.number(),
  karma_threshold: z.number().nullable(),
});
type DeletionOptions = z.infer<typeof deletionOptionsSchema>;

const commentSchema = z.object({
  body: z.string(),
  account: z.string().optional(),
});
type Comment = z.infer<typeof commentSchema>;

const postRequestContentSchema = z.object({
  title: z.string(),
  subreddit: z.string(),
  send_replies_to_inbox: z.boolean(),
  nsfw: z.boolean(),
  spoilers: z.boolean(),
  original_content: z.boolean(),
  comments: z.array(commentSchema).nullable(),
  flair: z.string().nullable(),
  text: z.string().nullable(),
  link: z.string().nullable(),
  file_id: z.string().nullable(),
});
type PostRequestContent = z.infer<typeof postRequestContentSchema>;

const postContentSchema = z.object({
  title: z.string(),
  subreddit: z.string(),
  flair: z.string().nullable(),
  original_content: z.boolean(),
  send_replies_to_inbox: z.boolean(),
  spoilers: z.boolean(),
  comments: z.array(commentSchema),
  body: postBodyContentsSchema,
  nsfw: z.boolean(),
});
export type PostContent = z.infer<typeof postContentSchema>;

export type LifecycleStatus = "scheduled" | "completed" | "attention" | "draft";
export type PostStatus =
  | "scheduled"
  | "rescheduled"
  | "pending"
  | "completed"
  | "failed"
  | "canceled";

const postRowBaseSchema = z.object({
  id: z.string(),
  content: postContentSchema,
  date_created: z.string(),
  date_updated: z.string(),
  date_scheduled: z.string(),
  deletion_options: deletionOptionsSchema.nullable(),
  account: z.string(),
});
type PostRowBase = z.infer<typeof postRowBaseSchema>;

const scheduledPostRowSchema = postRowBaseSchema.extend({
  lifecycle: z.literal("scheduled"),
  status: z.union([
    z.literal("scheduled"),
    z.literal("rescheduled"),
    z.literal("pending"),
  ]),
});
export type ScheduledPostRow = z.infer<typeof scheduledPostRowSchema>;

const deletionCauseSchema = z.union([
  z.literal("autodelete"),
  z.literal("app"),
  z.literal("deleted"),
  z.literal("removed"),
]);
type DeletionCause = z.infer<typeof deletionCauseSchema>;

const postContentUploadDataSchema = z.object({
  url: z.string(),
  provider: thirdPartyUploadProviderSchema,
  username: z.string().optional(),
  deleted: z.literal(true).optional(),
});
export type PostContentUploadData = z.infer<typeof postContentUploadDataSchema>;

const completedPostRowSchema = postRowBaseSchema.extend({
  lifecycle: z.literal("completed"),
  status: z.literal("completed"),
  date_posted: z.string(),
  link: z.string(),
  caveats: z.array(z.string()),
  score: z.number(),
  comments: z.number(),
  last_refreshed: z.string(),
  deleted: z.boolean(),
  deletion_cause: deletionCauseSchema.nullable(),
  upload: postContentUploadDataSchema.nullable(),
});
export type CompletedPostRow = z.infer<typeof completedPostRowSchema>;

const failedPostRowSchema = postRowBaseSchema.extend({
  lifecycle: z.literal("attention"),
  status: z.union([z.literal("canceled"), z.literal("failed")]),
  date_attempted: z.string(),
  failure_codes: z.array(z.string()),
});
export type FailedPostRow = z.infer<typeof failedPostRowSchema>;

export const postRowSchema = z.union([
  scheduledPostRowSchema,
  completedPostRowSchema,
  failedPostRowSchema,
]);
export type PostRow = z.infer<typeof postRowSchema>;

const postDataSchema = z.object({
  posts: z.array(postRowSchema),
  cursor: z.string().optional(),
});
export type PostData = z.infer<typeof postDataSchema>;

enum ContentStatus {
  active = "ACTIVE",
  archived = "ARCHIVED",
}

export interface ReusableContent extends Metadata {
  status: ContentStatus;
  content_title: string;
  default_post_title: string;
  default_account: string;
  default_original_content: boolean;
  default_send_replies_to_inbox: boolean;
  default_spoilers: boolean;
  nsfw: boolean;
}

export interface PostStub {
  account: string;
  scheduled_date: string;
  csv_index: number;
  edited_after_upload: boolean;
  marked_as_deleted: boolean;
  marked_as_scheduled: boolean;
  id: string;
  content: PostRequestContent;
  flair: string | null;
  deletion_options: {
    interval_in_hours: number;
    karma_threshold: number | null;
  } | null;
  errors?: {
    title?: string[];
    text?: string[];
    link?: string[];
    subreddit?: string[];
    account?: string[];
    flair?: string[];
    spoiler?: string[];
    oc?: string[];
    nsfw?: string[];
    send_replies?: string[];
    delete_after?: string[];
    deletion_threshold?: string[];
    scheduled_date?: string[];
    comment?: string[];
    file_id?: string[];
  };
}

export interface ValidatedPostStub {
  data: PostStub;
  display: {
    subreddit_display_name: string;
    flair?: LinkFlair;
    media_file_info?: MediaFileInfoForDisplay;
    computed_time?: true;
    loading_time: boolean;
  } | null;
}
