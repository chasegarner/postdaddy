// Maps up with the backend service response

import { z } from "zod";
import { linkFlairSchema } from "@/api/subreddits";
import { thirdPartyUploadProviderSchema } from "./app-context";

const textContentSchema = z.object({
  type: z.literal("text"),
  text: z.string(),
});

const linkContentSchema = z.object({
  type: z.literal("link"),
  link: z.string(),
});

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

const mediaContentSchema = z.object({
  type: z.literal("media"),
  info: mediaFileInfoForDisplaySchema,
});

const invalidMediaContentSchema = z.object({
  type: z.literal("media"),
  info: z.null(),
});

const postBodyContentsSchema = z.union([
  textContentSchema,
  linkContentSchema,
  mediaContentSchema,
]);
export type PostBodyContents = z.infer<typeof postBodyContentsSchema>;

const postBodyContentsUiLayerSchema = z.union([
  postBodyContentsSchema,
  invalidMediaContentSchema,
]);
export type PostBodyContentsUiLayer = z.infer<
  typeof postBodyContentsUiLayerSchema
>;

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
export type DeletionOptions = z.infer<typeof deletionOptionsSchema>;

const commentSchema = z.object({
  body: z.string(),
  account: z.string().optional(),
});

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
export type PostRequestContent = z.infer<typeof postRequestContentSchema>;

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

const contentStatusSchema = z.union([
  z.literal("ACTIVE"),
  z.literal("ARCHIVED"),
]);

const reusableContentSchema = z.object({
  status: contentStatusSchema,
  content_title: z.string(),
  default_post_title: z.string(),
  default_account: z.string(),
  default_original_content: z.boolean(),
  default_send_replies_to_inbox: z.boolean(),
  default_spoilers: z.boolean(),
  nsfw: z.boolean(),
});
export type ReusableContent = z.infer<typeof reusableContentSchema>;

const postStubSchema = z.object({
  account: z.string(),
  scheduled_date: z.string(),
  csv_index: z.number(),
  edited_after_upload: z.boolean(),
  marked_as_deleted: z.boolean(),
  marked_as_scheduled: z.boolean(),
  id: z.string(),
  content: postRequestContentSchema,
  flair: z.string().nullable(),
  deletion_options: z
    .object({
      interval_in_hours: z.number(),
      karma_threshold: z.number().nullable(),
    })
    .nullable(),
  errors: z
    .object({
      title: z.array(z.string()).optional(),
      text: z.array(z.string()).optional(),
      link: z.array(z.string()).optional(),
      subreddit: z.array(z.string()).optional(),
      account: z.array(z.string()).optional(),
      flair: z.array(z.string()).optional(),
      spoiler: z.array(z.string()).optional(),
      oc: z.array(z.string()).optional(),
      nsfw: z.array(z.string()).optional(),
      send_replies: z.array(z.string()).optional(),
      delete_after: z.array(z.string()).optional(),
      deletion_threshold: z.array(z.string()).optional(),
      scheduled_date: z.array(z.string()).optional(),
      comment: z.array(z.string()).optional(),
      file_id: z.array(z.string()).optional(),
    })
    .nullable(),
});
export type PostStub = z.infer<typeof postStubSchema>;

export const validatedPostStubSchema = z.object({
  data: postStubSchema,
  display: z
    .object({
      subreddit_display_name: z.string(),
      flair: linkFlairSchema.optional(),
      media_file_info: mediaFileInfoForDisplaySchema.optional(),
      computed_time: z.literal(true).optional(),
      loading_time: z.boolean(),
    })
    .nullable(),
});
export type ValidatedPostStub = z.infer<typeof validatedPostStubSchema>;
