from shared.content.filesystem import FileRecord
from shared.post_model import RedditMediaUploadDestination


# If you make changes to this function, changes must also be made in "FormImageInput.tsx"
# You must also update the documentation page
def determine_reddit_media_upload_service(
    file_record: FileRecord,
    *,
    subreddit_nsfw: bool,
    subreddit_allows_images: bool,
    subreddit_allows_videos: bool,
    subreddit_allows_gifs: bool,
) -> RedditMediaUploadDestination:
    if file_record["type"] == "image":
        if subreddit_allows_images:
            return RedditMediaUploadDestination.DIRECT
        return (
            RedditMediaUploadDestination.REDGIFS
            if file_record["classification"] == "adult"
            else RedditMediaUploadDestination.IMGVAULT
        )
    elif file_record["type"] == "video":
        if (
            subreddit_nsfw
            or not subreddit_allows_videos
            or file_record["classification"] != "sfw"
        ):
            return (
                RedditMediaUploadDestination.REDGIFS
                if file_record["classification"] == "adult"
                else RedditMediaUploadDestination.IMGVAULT
            )
        return RedditMediaUploadDestination.DIRECT
    else:
        if subreddit_allows_gifs:
            return RedditMediaUploadDestination.DIRECT
        return (
            RedditMediaUploadDestination.REDGIFS
            if file_record["classification"] == "adult"
            else RedditMediaUploadDestination.IMGVAULT
        )
