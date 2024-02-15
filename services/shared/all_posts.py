from shared.reddit.post_model import RedditPost, RedditRowTypes, UserVisibleRedditPost
from shared.tiktok.post_model import TikTokPost, TikTokRowTypes, TikTokUserVisiblePost

AllPostsType = RedditPost | TikTokPost
AllUserVisiblePostType = UserVisibleRedditPost | TikTokUserVisiblePost

AllPostRowTypes = RedditRowTypes | TikTokRowTypes
