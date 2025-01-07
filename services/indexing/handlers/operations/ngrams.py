import collections
from itertools import islice
import re
from typing import TYPE_CHECKING, Final, ReadOnly, TypedDict
import unicodedata

if TYPE_CHECKING:
    from collections.abc import Generator

_STOP_WORDS: Final = frozenset(
    [
        "in",
        "the",
        "of",
        "my",
        "have",
        "has",
        "had",
        "a",
        "an",
        "on",
        "with",
        "for",
        "this",
        "that",
        "there",
        "be",
        "is",
        "was",
        "were",
        "and",
        "or",
        "but",
        "got",
        "at",
        "if",
        "to",
        "one",
        "as",
        "from",
        "into",
        "it",
        "so",
        "i",
        "am",
        "by",
        "out",
        "what",
        "how",
        "me",
    ]
)
_PUNCTUATION: Final = r"""!"#$%&()*+,./:;<=>?@[\]^_`{|}~…"""

# Added because subs like GoneWild include a gender notation
# Not the most robust way to handle this, but there's not much of a reason
# anyone would use "m" or "f" in the middle of a title
_NON_WORDS: Final = frozenset(["", "m", "f", "-"])


class NGram(TypedDict):
    phrase: ReadOnly[str]
    count: ReadOnly[int]


# TODO: If a phrase is a part of a larger phrase, remove it from the lower
# list. For example, in r/JamesBond, remove "view to a kill" and "a view to a"
# but leave "a view to a kill"


class NGramGenerator:
    def __init__(self, variants: list[int] | None = None):
        if not variants:
            variants = [2, 3, 4, 5, 6]
        self._variants = variants
        self._tokens: list[str] = []
        self._counter = 0

    def add_sentence(self, sentence: str):
        sanitized_words = _split_and_sanitize(sentence, self._counter)
        self._tokens.extend(sanitized_words)
        self._tokens.append(f"#{self._counter}#")
        self._counter += 1

    def compute_ngrams(self, limit: int = 10):
        return {n: _get_ngrams(self._tokens, n, limit) for n in self._variants}


def _split_and_sanitize(words: str, stop_id: int):
    substop = 0
    words = words.lower()
    words = words.replace("&amp;", "and")
    words = words.replace("…", ".")

    def replace_instance(_m: re.Match[str]):
        nonlocal substop
        replacement = f" #{stop_id}-{substop}# "
        substop += 1
        return replacement

    words = re.sub(r"!", replace_instance, words)
    words = re.sub(r"\.", replace_instance, words)
    words = re.sub(r"\?", replace_instance, words)

    words = _remove_accents(words)
    words = _remove_non_ascii(words)

    return [x for x in _remove_punctuation(words.split()) if x not in _NON_WORDS]


def _remove_accents(words: str):
    nfkd_form = unicodedata.normalize("NFKD", words)
    return "".join([c for c in nfkd_form if not unicodedata.combining(c)])


def _remove_non_ascii(words: str):
    return words.encode("ascii", "ignore").decode("ascii").lower()


def _remove_punctuation(words: list[str]):
    return [s.translate(str.maketrans("", "", _PUNCTUATION)) for s in words]


def _get_ngrams(text: list[str], n: int, limit: int) -> list[NGram]:
    common_ngrams = collections.Counter(_make_ngrams(text, n)).most_common(limit + 20)
    filtered_ngrams: Generator[NGram] = (
        {"phrase": " ".join(words), "count": count}
        for words, count in common_ngrams
        if count > 2 and len(_STOP_WORDS.intersection(words)) != len(frozenset(words))
    )
    return list(islice(filtered_ngrams, limit))


def _make_ngrams(text: list[str], n: int):
    return zip(*[text[i:] for i in range(n)], strict=False)
