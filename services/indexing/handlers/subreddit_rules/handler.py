from datetime import timedelta
import logging
from typing import (
    Optional,
    cast,
)

from indexing.handlers.error import SubredditException
from indexing.handlers.sources import raw_subreddit_about
from indexing.handlers.subreddit_rules import model
from shared.dynamo import DynamoAdapter
from shared.sqs import SqsAdapter
from shared.util import get_datetime_from_iso_string, now


logger = logging.getLogger(__name__)


class SubredditRulesHandler:
    def __init__(
        self,
        table_adapter: DynamoAdapter,
        queue_adapter: SqsAdapter,
    ):
        self._table_adapter = table_adapter
        self._queue_adapter = queue_adapter

    def get_normalized_subreddit_name(self, subreddit_name: str) -> Optional[str]:
        # Get the cached name, if available
        rules = self.get_rules(subreddit_name)
        if rules:
            if rules["rules"]:
                return rules["rules"]["display_name"]
            else:
                # Subreddit isn't valid
                return None

        # Get the name directly from Reddit as a fallback
        try:
            data = raw_subreddit_about.get_info_for_subreddit(subreddit_name)
        except SubredditException:
            return None
        except Exception:
            logger.exception("Failed to get fallback normalized subreddit name")
            return subreddit_name.lower()

        try:
            return data["data"]["display_name"]
        except KeyError:
            logger.exception(
                "display_name not found in subreddit information blob for r/%s",
                subreddit_name,
            )

        return subreddit_name.lower()

    def get_rules(self, subreddit_name: str):
        sanitized_subreddit = _sanitize_subreddit_query(subreddit_name)

        data_row = self._get_rules_row(sanitized_subreddit)

        if self._should_index(sanitized_subreddit, data_row):
            self._request_indexing(sanitized_subreddit, first_index=data_row is None)

        if data_row is None:
            return None

        return data_row

    def get_batch(self, subreddit_names: list[str]):
        sanitized_names = set(
            [_sanitize_subreddit_query(name) for name in subreddit_names]
        )
        results = self._table_adapter.batch_read_parallel(
            [
                {
                    "id": model.make_subreddit_rules_partition_key(name),
                    "sort_key": model.SUBREDDIT_RULES_SORT_KEY,
                }
                for name in sanitized_names
            ]
        )

        results = cast(list[Optional[model.SubredditRulesDataRow]], results)

        ret = {
            item["id"].split("_", 1)[-1]: item for item in results if item is not None
        }

        self._request_batch_indexing(list(sanitized_names.difference(ret)), True)

        previously_indexed = list(set(ret))
        self._request_batch_indexing(
            [item for item in previously_indexed if self._should_index(item, ret[item])]
        )

        return ret

    def _should_index(
        self,
        query: str,
        data_row: Optional[model.SubredditRulesDataRow],
    ):
        if not data_row:
            # TODO: There is a small chance that an indexing job will get executed twice if it's run twice in the same small window
            # A queue with a de-dup ID would fix that easily
            return True

        if data_row["code"] == model.SubredditErrorCode.BANNED:
            return False

        # If last_updated is non-null in metadata_row, it means a full index has been completed
        if not data_row["last_updated"]:
            return False

        last_updated = get_datetime_from_iso_string(data_row["last_updated"])
        if now() > (last_updated + timedelta(days=3)):
            return True

    def _get_rules_row(self, query: str):
        result = self._table_adapter.read(
            {"name": "id", "value": model.make_subreddit_rules_partition_key(query)},
            {"name": "sort_key", "value": model.SUBREDDIT_RULES_SORT_KEY},
        )
        return cast(Optional[model.SubredditRulesDataRow], result)

    def _request_indexing(self, query: str, *, first_index: bool = False):
        self._queue_adapter.enqueue(
            {
                "type": model.SUBREDDIT_RULES_QUEUE_EVENT_TYPE,
                "name": query,
                "first_index": first_index,
            }
        )

    def _request_batch_indexing(self, requests: list[str], first_index: bool = False):
        logger.warning(
            "Requesting indexing for a batch (first time - %s): %s",
            first_index,
            requests,
        )
        self._queue_adapter.batch_enqueue(
            [
                {
                    "type": model.SUBREDDIT_RULES_QUEUE_EVENT_TYPE,
                    "name": subreddit_name,
                    "first_index": first_index,
                }
                for subreddit_name in requests
            ]
        )


_PUNCTUATION = r"""!"#$%&()*+,./:;<=>?@[\]^`{|}~- """


def _sanitize_subreddit_query(query: str):
    ascii_only = query.encode("ascii", "ignore").decode("ascii").lower()
    return ascii_only.translate(str.maketrans("", "", _PUNCTUATION))[:20]
