import pytest

from indexing.handlers.common import is_media


def test_is_media_self_post():
    assert not is_media(
        {
            "is_self": True,
            "domain": "something.com",
            "post_hint": "image",
            "url_overridden_by_dest": "https://something.com",
        }
    )
    assert is_media(
        {
            "is_self": False,
            "domain": "something.com",
            "post_hint": "image",
            "url_overridden_by_dest": "https://something.com",
        }
    )


@pytest.mark.parametrize(
    ("post_hint", "expected_result"),
    [("rich:video", True), ("image", True), ("link", False)],
)
def test_post_hints(post_hint: str, *, expected_result: bool):
    assert (
        is_media(
            {
                "is_self": False,
                "domain": "something.com",
                "post_hint": post_hint,
                "url_overridden_by_dest": "https://something.com",
            }
        )
        == expected_result
    )


@pytest.mark.parametrize(
    ("domain", "expected_result"),
    [
        ("i.redd.it", True),
        ("i.imgur.com", True),
        ("redgifs.com", True),
        ("something.com", False),
    ],
)
def test_is_media_known_domains(domain: str, *, expected_result: bool):
    assert (
        is_media(
            {
                "is_self": False,
                "domain": domain,
                "post_hint": "link",
                "url_overridden_by_dest": f"https://{domain}",
            }
        )
        == expected_result
    )


@pytest.mark.parametrize(
    ("url", "expected_result"),
    [
        ("https://something.com/test.jpg", True),
        ("https://something.com/test.txt", False),
        ("https://something.com/test.mp4?this=one&that=two", True),
        ("https://something.com/parts.test.mp4?this=one&that=two", True),
        ("https://something.com", False),
        ("https://something.com/", False),
    ],
)
def test_is_media_urls(url: str, *, expected_result: bool):
    assert (
        is_media(
            {"is_self": False, "domain": "something.com", "url_overridden_by_dest": url}
        )
        == expected_result
    )
