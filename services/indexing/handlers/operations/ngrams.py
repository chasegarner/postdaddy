import collections
from typing import Optional, TypedDict


_PUNCTUATION = r"""!"#$%&()*+,./:;<=>?@[\]^_`{|}~…"""

# Added because subs like GoneWild include a gender notation
# Not the most robust way to handle this, but there's not much of a reason
# anyone would use "m" or "f" in the middle of a title
_NON_WORDS = frozenset(["", "m", "f"])


class NGram(TypedDict):
    phrase: str
    count: int


# TODO: If n-gram phrases are all stop words, omit them.


class NGramGenerator:
    def __init__(self, variants: Optional[list[int]] = None):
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
        print(self._tokens)
        return {n: _get_ngrams(self._tokens, n, limit) for n in self._variants}


def _split_and_sanitize(words: str, stop_id: int):
    substop = 0
    words = words.lower()
    words = words.replace("&amp;", "and")
    words = words.replace("…", ".")
    words = words.replace("!", f" #{stop_id}-{substop}# ")
    substop += 1
    words = words.replace(".", f" -{stop_id}-{substop}- ")
    substop += 1
    words = words.replace("?", f" -{stop_id}-{substop}- ")
    words = words.replace("’", "'")
    words = _remove_non_ascii(words)
    return [x for x in _remove_punctuation(words.split()) if x not in _NON_WORDS]


def _remove_non_ascii(words: str):
    return words.encode("ascii", "ignore").decode("ascii").lower()


def _remove_punctuation(words: list[str]):
    return [s.translate(str.maketrans("", "", _PUNCTUATION)) for s in words]


def _get_ngrams(text: list[str], n: int, limit: int) -> list[NGram]:
    common_ngrams = collections.Counter(_make_ngrams(text, n)).most_common(limit)
    return [
        {"phrase": " ".join(words), "count": count} for words, count in common_ngrams
    ]


def _make_ngrams(text: list[str], n: int):
    return zip(*[text[i:] for i in range(n)])
