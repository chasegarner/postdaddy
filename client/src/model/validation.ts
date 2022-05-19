export interface RedditPostValidationRules {
  subreddit: {
    title_blacklist: string[];
    title_required_words: string[];
    title_min_length: number | null;
    title_max_length: number | null;
    title_regex_requirements: string[];
    text_enabled: boolean;
    text_body_mode: "required" | "optional" | "title_only";
    text_body_blacklist: string[];
    text_body_required_words: string[];
    text_body_min_length: number | null;
    text_body_max_length: number | null;
    text_regex_requirements: string[];
    links_enabled: boolean;
    link_blacklist: string[];
    link_whitelist: string[];
    images_enabled: boolean;
    original_content_enabled: boolean;
    original_content_required: boolean;
    flair_enabled: boolean;
    flair_required: boolean;
    spoilers_enabled: boolean;
  };
  account: {
    can_post: boolean;
    reason: string | null;
  } | null;
}

export interface SubredditAccessError {
  reason: "banned" | "private" | "noexist" | "user";
}
