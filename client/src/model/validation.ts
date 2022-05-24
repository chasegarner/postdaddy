export interface RedditPostValidationRules {
  subreddit: {
    title_blacklist: string[]; // Done
    title_required_words: string[]; // Done
    title_min_length: number | null; // Done
    title_max_length: number | null; // Done
    title_regex_requirements: string[]; // Done
    text_enabled: boolean; // Done
    text_body_mode: "required" | "optional" | "title_only";
    text_body_blacklist: string[]; // Done
    text_body_required_words: string[]; // Done
    text_body_min_length: number | null; // Done
    text_body_max_length: number | null; // Done
    text_regex_requirements: string[]; // Done
    links_enabled: boolean; // Done
    link_blacklist: string[]; // Done
    link_whitelist: string[]; // Done
    images_enabled: boolean; // Done
    original_content_enabled: boolean; // Done
    original_content_required: boolean; // Done
    flair_enabled: boolean;
    flair_required: boolean;
    spoilers_enabled: boolean; // Done
  };
  account: {
    can_post: boolean;
    reason: string | null;
  } | null;
}

export interface SubredditAccessError {
  reason: "banned" | "private" | "noexist" | "user";
}
