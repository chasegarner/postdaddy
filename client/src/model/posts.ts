// Maps up with the backend service response

interface ContentBase {
  // link: string | null;
  // content: string | null;
  // file_id: string | null;
  nsfw: boolean;
}

interface TextContent {
  type: "text";
  text: string;
}

interface LinkContent {
  type: "link";
  link: string;
}

interface MediaContent {
  type: "media";
  file_id: string;
}

export type PostBodyContents = TextContent | LinkContent | MediaContent;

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

export interface PostContent extends ContentBase {
  title: string;
  subreddit: string;
  flair: string | null;
  original_content: boolean;
  send_replies_to_inbox: boolean;
  spoilers: boolean;
  comments: Comment[];
  body: PostBodyContents;
}

export type LifecycleStatus = "scheduled" | "completed" | "attention";
export type PostStatus =
  | "scheduled"
  | "rescheduled"
  | "pending"
  | "completed"
  | "failed"
  | "canceled";

export interface PostRow {
  id: string;
  content: PostContent;
  date_created: string;
  date_updated: string;
  date_scheduled: string;
  date_posted: string | null;
  status: PostStatus;
  lifecycle: LifecycleStatus;
  link: string | null;
  failure_reason: string | null;
  deletion_options: DeletionOptions | null;
  account: string;
}

export interface PostData {
  posts: PostRow[];
  cursor?: string;
}

enum ContentStatus {
  active = "ACTIVE",
  archived = "ARCHIVED",
}

export interface ReusableContent extends ContentBase, Metadata {
  status: ContentStatus;
  content_title: string;
  default_post_title: string;
  default_account: string;
  default_original_content: boolean;
  default_send_replies_to_inbox: boolean;
  default_spoilers: boolean;
}

// TODO: Add comment support
export interface PostStub {
  account: string;
  scheduled_date: string;
  csv_index: number;
  edited_after_upload: boolean;
  marked_as_deleted: boolean;
  marked_as_scheduled: boolean;
  id: string;
  content: PostContent;
  deletion_options: {
    interval_in_hours: number;
    karma_threshold: number | null;
  } | null;
  errors?: {
    title?: string[];
    content?: string[];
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
  };
}
