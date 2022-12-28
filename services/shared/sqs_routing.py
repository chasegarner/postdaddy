from dataclasses import dataclass
import json
import logging
from typing import Any, Callable, Optional

from shared.types import LambdaSqsEvent, SqsMessage, SqsMessageAttributes


logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Message:
    body: dict[str, Any]
    raw_body: str
    _attributes: SqsMessageAttributes

    def get_attribute(self, attribute_name: str):
        attribute_value = self._attributes.get(attribute_name)
        if not attribute_value:
            raise AttributeError(name=attribute_name)
        return attribute_value["stringValue"]

    def get_attributes_string(self):
        return str(self._attributes)


RequestHandler = Callable[[Message], bool]
RequestValidator = Callable[[Message], bool]


class SqsRouter:
    def __init__(self, *, validator: Optional[RequestValidator] = None):
        self._routes: dict[str, RequestHandler] = {}
        self._validator = validator

    def run(self, event: LambdaSqsEvent):
        records = event["Records"]

        failures: list[str] = []

        for record in records:
            completed_normally = self._run_route(record)
            if not completed_normally:
                failures.append(record["messageId"])

        return _generate_batch_item_failures(failures)

    def _run_route(self, raw_message: SqsMessage):
        message = Message(
            json.loads(raw_message["body"]),
            raw_message["body"],
            raw_message["messageAttributes"],
        )
        try:
            route_handler = self._resolve_route(message)
        except KeyError:
            logger.info("Route could not be resolved...")
            return True
        else:
            if not route_handler:
                logger.info("Could not find route handler for %s", message.body)
                return True
            response = route_handler(message)

        return response

    def _resolve_route(self, message: Message):
        try:
            target: str = message.body["hook"]["target"]
        except KeyError:
            return None
        _domain, path = target.split("v1")
        logger.info("Handling route: %s", path)
        return self._routes.get(path)

    def route(self, route: str):
        def decorator(f: RequestHandler):
            self._routes[route] = f
            return f

        return decorator


def _generate_batch_item_failures(failed_ids: list[str]):
    return [{"itemIdentifier": id_} for id_ in failed_ids]
