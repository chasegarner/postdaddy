from typing import Literal

from shared.content.filesystem import ContentClassification
from shared.reddit.post_model import RedditMediaUploadDestination


# If you make changes to this function, changes must also be made in "FormImageInput.tsx"
# You must also update the documentation page
def determine_reddit_media_upload_service(
    file_type: Literal["image", "animation", "video", "audio", "other"],
    file_classification: ContentClassification,
    *,
    subreddit_nsfw: bool,
    subreddit_allows_images: bool,
    subreddit_allows_videos: bool,
    subreddit_allows_gifs: bool,
) -> RedditMediaUploadDestination:
    if file_type == "image":
        if subreddit_allows_images:
            return RedditMediaUploadDestination.DIRECT
        return (
            RedditMediaUploadDestination.REDGIFS
            if file_classification == "adult"
            else RedditMediaUploadDestination.IMGVAULT
        )
    elif file_type == "video":
        if (
            subreddit_nsfw
            or not subreddit_allows_videos
            or file_classification != "sfw"
        ):
            return (
                RedditMediaUploadDestination.REDGIFS
                if file_classification == "adult"
                else RedditMediaUploadDestination.IMGVAULT
            )
        return RedditMediaUploadDestination.DIRECT
    else:
        if subreddit_allows_gifs:
            return RedditMediaUploadDestination.DIRECT
        return (
            RedditMediaUploadDestination.REDGIFS
            if file_classification == "adult"
            else RedditMediaUploadDestination.IMGVAULT
        )
