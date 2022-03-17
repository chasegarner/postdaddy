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

interface PostContent extends ContentBase {
  title: string;
  account: string;
  subreddit: string;
  flair: string;
  original_content: boolean;
  send_replies_to_inbox: boolean;
  spoilers: boolean;
}

type PostStatus = "scheduled" | "posted";

export interface PostRow extends PostContent, Metadata {
  // contents: PostContent,
  status: PostStatus;
  scheduled_date: string;
}

export interface PostData {
  posts: PostRow[];
  last?: string;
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
