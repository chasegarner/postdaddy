export interface WordFrequency {
  word: string;
  frequency: number;
}

export interface TopTitleData {
  score: number;
  title: string;
  permalink: string;
  src: string | null;
  nsfw: boolean;
  comment_count: number;
}

export interface TopTitleDataWithAuthor extends TopTitleData {
  author: string;
  subreddit: string;
}

export interface SubredditMediaData extends TopTitleDataWithAuthor {
  src: string;
}

export interface BestTimeLives {
  day: number;
  hour: number;
  minute: number;
}
