import json
import logging
from typing import Any
from shared.types import LambdaContext, LambdaSqsEvent


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    failures: list[str] = []

    for record in records:
        body = json.loads(record["body"])
        try:
            _handle_index_event(body)
        except Exception:
            logger.exception("Failed to process indexing event")
            failures.append(record["messageId"])

    return {"batchItemFailures": _generate_batch_item_failures(failures)}


def _handle_index_event(index_event: Any):  # RawIndexEvent):
    pass


def _generate_batch_item_failures(failed_ids: list[str]):
    return [{"itemIdentifier": id_} for id_ in failed_ids]
