// Maps up with the backend service response

interface ContentBase {
  link: string | null;
  content: string | null;
  nsfw: boolean;
}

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

export interface PostContent extends ContentBase {
  title: string;
  subreddit: string;
  flair: string | null;
  original_content: boolean;
  send_replies_to_inbox: boolean;
  spoilers: boolean;
  comment: string | null;
}

export type LifecycleStatus = "scheduled" | "completed" | "attention";
export type PostStatus =
  | "scheduled"
  | "rescheduled"
  | "pending"
  | "completed"
  | "failed"
  | "canceled"
  | "deleted"
  | "deleted-on-app"
  | "deleted-by-autodelete";

export interface PostRow extends Metadata {
  contents: PostContent;
  lifecycle: LifecycleStatus;
  status: PostStatus;
  scheduled_date: string;
  posted_date: string | null;
  url: string | null;
  account: string;
  failure_reason: string | null;
  deletion_options: DeletionOptions | null;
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
  contents: {
    title: string;
    content: string | null;
    link: string | null;
    subreddit: string;
    flair: string | null;
    spoilers: boolean;
    original_content: boolean;
    nsfw: boolean;
    send_replies_to_inbox: boolean;
    comment: string | null;
  };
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
