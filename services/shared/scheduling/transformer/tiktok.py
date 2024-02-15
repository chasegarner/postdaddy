from shared.post_model import LifecycleStatus, PostStatus
from shared.tiktok.post_model import TikTokPost, TikTokUserVisiblePost


# TODO
def make_user_visible_post(_post: TikTokPost) -> TikTokUserVisiblePost:
    return {
        "service": "tiktok",
        "account": "test",
        "id": "...",
        "content": {"title": ""},
        "date_created": "",
        "date_updated": "",
        "date_scheduled": "",
        "status": PostStatus.SCHEDULED,
        "lifecycle": LifecycleStatus.SCHEDULED,
    }
