// Maps up with the backend service response

import { ContentClassification } from "../api/content";
import { LinkFlair } from "../api/subreddits";
import { ThirdPartyUploadProvider } from "./app-context";

interface TextContent {
  type: "text";
  text: string;
}

interface LinkContent {
  type: "link";
  link: string;
}

interface MediaFileInfoForDisplay {
  file_id: string;
  url: string;
  file_type: "animation" | "image" | "video";
  mime_type: string;
  classification: ContentClassification;
}

interface MediaContent {
  type: "media";
  info: MediaFileInfoForDisplay;
}

interface InvalidMediaContent {
  type: "media";
  info: null;
}

export type PostBodyContents = TextContent | LinkContent | MediaContent;
export type PostBodyContentsUiLayer = PostBodyContents | InvalidMediaContent;

interface Metadata {
  id: string;
  date_created: string;
  created_by: string;
  date_updated: string;
  last_updated_by: string;
}

export interface DeletionOptions {
  interval_in_hours: number;
  karma_threshold: number | null;
}

interface Comment {
  body: string;
  account?: string;
}

export interface PostRequestContent {
  title: string;
  subreddit: string;
  send_replies_to_inbox: boolean;
  nsfw: boolean;
  spoilers: boolean;
  original_content: boolean;
  comments: Comment[] | null;
  flair: string | null;
  text: string | null;
  link: string | null;
  file_id: string | null;
}

export interface PostContent {
  title: string;
  subreddit: string;
  flair: string | null;
  original_content: boolean;
  send_replies_to_inbox: boolean;
  spoilers: boolean;
  comments: Comment[];
  body: PostBodyContents;
  nsfw: boolean;
}

export type LifecycleStatus = "scheduled" | "completed" | "attention" | "draft";
export type PostStatus =
  | "scheduled"
  | "rescheduled"
  | "pending"
  | "completed"
  | "failed"
  | "canceled";

interface PostRowBase {
  id: string;
  content: PostContent;
  date_created: string;
  date_updated: string;
  date_scheduled: string;
  deletion_options: DeletionOptions | null;
  account: string;
}

export interface ScheduledPostRow extends PostRowBase {
  lifecycle: "scheduled";
  status: "scheduled" | "rescheduled" | "pending";
}

type DeletionCause = "autodelete" | "app" | "deleted" | "removed";

export interface PostContentUploadData {
  url: string;
  provider: ThirdPartyUploadProvider;
  username?: string;
  deleted?: true;
}

export interface CompletedPostRow extends PostRowBase {
  lifecycle: "completed";
  status: "completed";
  date_posted: string;
  link: string;
  caveats: string[];
  score: number;
  comments: number;
  last_refreshed: string;
  deleted: boolean;
  deletion_cause: DeletionCause | null;
  upload: PostContentUploadData | null;
}

export interface FailedPostRow extends PostRowBase {
  lifecycle: "attention";
  status: "canceled" | "failed";
  date_attempted: string;
  failure_codes: string[];
}

export type PostRow = ScheduledPostRow | CompletedPostRow | FailedPostRow;

export interface PostData {
  posts: PostRow[];
  cursor?: string;
}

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
