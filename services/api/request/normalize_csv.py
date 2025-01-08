from collections import Counter
from typing import Any, Final

from shared.error import PreconditionError

REQUIRED_COLUMNS: Final = frozenset(
    ["title", "text", "link", "file", "subreddit", "account", "post_at"]
)


OPTIONAL_COLUMNS: Final = frozenset(
    [
        "comment",
        "send_replies",
        "nsfw",
        "spoiler",
        "oc",
        "delete_after",
        "delete_if_below",
        "flair",
        # Used in testing
        "_description",
    ]
)


KNOWN_COLUMNS: Final = REQUIRED_COLUMNS.union(OPTIONAL_COLUMNS)


class HeaderNormalizer:
    def __init__(
        self,
        *,
        headers: list[str],
        alias_list: list[tuple[list[str], str]],
        internal_transforms: list[tuple[str, str]],
    ):
        cleaned_headers = [header.lower().strip() for header in headers]
        self._header_list = cleaned_headers
        # TODO (Immut)
        self._header_set = set(cleaned_headers)  # Whitelisted (temporarily)
        self._known_aliases: list[tuple[list[str], str]] = alias_list
        self._transforms = internal_transforms

    @property
    def unknown_keys(self):
        pass

    @property
    def missing_keys(self):
        pass

    def normalize(self):
        # Check for duplicate keys
        if self._has_duplicates():
            results = Counter(self._header_list)
            raise DuplicateColumnsError(
                [(item, count) for item, count in results.items() if count > 1]
            )

        # Apply aliased column transforms
        for alias_list, target_column in self._known_aliases:
            self._process_aliases(alias_list, target_column)

        # Check for missing or extra keys
        self._validate_columns()

        # Apply internal column transforms
        for old_name, new_name in self._transforms:
            self._replace_column_name(old_name, new_name)

        return self._header_list

    def _has_duplicates(self):
        return len(self._header_list) != len(self._header_set)

    def _process_aliases(self, alias_list: list[str], target: str):
        # TODO: This process only allows one BadCsvSchemaError to be returned per validation
        equivalent_column_names = [*alias_list, target]
        found_columns = [
            column for column in equivalent_column_names if column in self._header_set
        ]
        if len(found_columns) > 1:
            raise BadCsvSchemaError(found_columns)
        if len(found_columns) == 0:
            return
        if found_columns[0] in alias_list:
            self._process_alias(found_columns[0], target)

    def _process_alias(self, alias: str, target: str):
        if alias in self._header_set and target not in self._header_set:
            self._replace_column_name(alias, target)

    def _replace_column_name(self, old_name: str, new_name: str):
        if new_name in self._header_set:
            error_message = "Error in the CSV parser"
            raise PreconditionError(error_message)
        self._header_set.remove(old_name)
        self._header_set.add(new_name)
        alias_index = self._header_list.index(old_name)
        self._header_list[alias_index] = new_name

    def _validate_columns(self):
        unknown_columns = self._header_set.difference(KNOWN_COLUMNS)
        missing_columns = REQUIRED_COLUMNS.difference(self._header_set)

        if missing_columns == REQUIRED_COLUMNS:
            raise NotACsvFile

        if missing_columns or unknown_columns:
            raise InvalidCsvHeaderError(
                missing_columns,
                unknown_columns,
            )


class CsvImportError(Exception):
    pass


class InvalidCsvHeaderError(CsvImportError):
    def __init__(
        self,
        missing_keys: set[str] | frozenset[str],  # Whitelisted (temporarily)
        unknown_keys: set[str] | frozenset[str],  # Whitelisted (temporarily)
        *args: Any,
        **kwargs: Any,
    ):
        super().__init__(
            f"Missing keys: {missing_keys}; Unknown keys: {unknown_keys}",
            *args,
            **kwargs,
        )
        self.missing_keys = sorted(missing_keys)
        self.unknown_keys = sorted(unknown_keys)


class BadCsvSchemaError(CsvImportError):
    def __init__(
        self,
        conflicts: list[str],
        *args: Any,
        **kwargs: Any,
    ):
        super().__init__(
            f"Conflicting headers: {conflicts}",
            *args,
            **kwargs,
        )
        self.conflicts = conflicts


class DuplicateColumnsError(CsvImportError):
    def __init__(
        self,
        duplicates: list[tuple[str, int]],
        *args: Any,
        **kwargs: Any,
    ):
        super().__init__(
            f"Duplicate items: {duplicates}",
            *args,
            **kwargs,
        )
        self.duplicates = duplicates


class NotACsvFile(CsvImportError):
    pass
