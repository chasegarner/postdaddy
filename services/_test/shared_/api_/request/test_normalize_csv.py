import pytest

from api.request import normalize_csv
from shared.error import PreconditionError


def test_alias_replace():
    normalizer = normalize_csv.HeaderNormalizer(
        headers=["t", "text", "link", "file", "subreddit", "account", "post_at"],
        alias_list=[(["t", "ti"], "title")],
        internal_transforms=[],
    )
    headers = normalizer.normalize()

    assert headers[0] == "title"


def test_alias_conflicts_with_other_header():
    normalizer = normalize_csv.HeaderNormalizer(
        headers=[
            "t",
            "title",
            "text",
            "link",
            "file",
            "subreddit",
            "account",
            "post_at",
        ],
        alias_list=[(["t", "ti"], "title")],
        internal_transforms=[],
    )

    with pytest.raises(normalize_csv.BadCsvSchemaError) as e:
        normalizer.normalize()

    assert frozenset(e.value.conflicts) == {"t", "title"}


def test_two_aliases_conflict():
    normalizer = normalize_csv.HeaderNormalizer(
        headers=["t", "ti", "text", "link", "file", "subreddit", "account", "post_at"],
        alias_list=[(["t", "ti"], "title")],
        internal_transforms=[],
    )

    with pytest.raises(normalize_csv.BadCsvSchemaError) as e:
        normalizer.normalize()

    assert frozenset(e.value.conflicts) == {"t", "ti"}


def test_internal_replace():
    normalizer = normalize_csv.HeaderNormalizer(
        headers=["title", "text", "link", "file", "subreddit", "account", "post_at"],
        alias_list=[],
        internal_transforms=[("post_at", "scheduled_date")],
    )
    headers = normalizer.normalize()

    assert headers[6] == "scheduled_date"


def test_internal_replace_conflict():
    normalizer = normalize_csv.HeaderNormalizer(
        headers=["title", "text", "link", "file", "subreddit", "account", "post_at"],
        alias_list=[],
        internal_transforms=[("post_at", "account")],
    )

    with pytest.raises(PreconditionError):
        normalizer.normalize()


def test_no_columns_found():
    normalizer = normalize_csv.HeaderNormalizer(
        headers=[], alias_list=[], internal_transforms=[]
    )

    with pytest.raises(normalize_csv.NotACsvFile):
        normalizer.normalize()


def test_missing_required_field():
    normalizer = normalize_csv.HeaderNormalizer(
        headers=["title", "text", "link", "file", "post_at"],
        alias_list=[],
        internal_transforms=[],
    )

    with pytest.raises(normalize_csv.InvalidCsvHeaderError) as e:
        normalizer.normalize()

    assert frozenset(e.value.missing_keys) == {"subreddit", "account"}


def test_optional_fields():
    normalizer = normalize_csv.HeaderNormalizer(
        headers=[
            "title",
            "text",
            "link",
            "file",
            "subreddit",
            "account",
            "post_at",
            "comment",
            "send_replies",
            "nsfw",
            "spoiler",
            "oc",
            "delete_after",
            "delete_if_below",
            "flair",
        ],
        alias_list=[],
        internal_transforms=[("post_at", "scheduled_date")],
    )
    normalizer.normalize()


def test_extra_field():
    normalizer = normalize_csv.HeaderNormalizer(
        headers=[
            "title",
            "text",
            "link",
            "file",
            "subreddit",
            "account",
            "post_at",
            "whatsthis",
        ],
        alias_list=[],
        internal_transforms=[],
    )

    with pytest.raises(normalize_csv.InvalidCsvHeaderError) as e:
        normalizer.normalize()

    assert frozenset(e.value.unknown_keys) == {"whatsthis"}


def test_fail_on_duplicate():
    normalizer = normalize_csv.HeaderNormalizer(
        headers=[
            "title",
            "text",
            "link",
            "file",
            "subreddit",
            "account",
            "post_at",
            "post_at",
            "account",
            "account",
        ],
        alias_list=[],
        internal_transforms=[],
    )
    with pytest.raises(normalize_csv.DuplicateColumnsError) as e:
        normalizer.normalize()

    assert e.value.duplicates == [("account", 3), ("post_at", 2)]
