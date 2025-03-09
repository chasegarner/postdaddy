import abc
from collections.abc import Callable
from dataclasses import dataclass
import json
import logging
from typing import Any, Final, Generic, TypeVar
from urllib.parse import parse_qs

from shared.aws.lambda_types import LambdaSqsEvent, SqsMessage, SqsMessageAttributes
from shared.tc import trycast

T = TypeVar("T")

logger: Final = logging.getLogger(__name__)


@dataclass(frozen=True)
class Message:
    json_body: dict[str, Any]
    string_body: str
    _attributes: SqsMessageAttributes

    def get_string_attribute(self, attribute_name: str):
        attribute_value = self._attributes.get(attribute_name)
        if attribute_value is None:
            return None
        return attribute_value.get("stringValue")

    def get_body_as(self, type_: type[T]) -> T | None:
        return trycast(type_, self.json_body)

    def get_attributes_string(self):
        return str(self._attributes)


RequestHandler = Callable[[Message], bool]
RequestValidator = Callable[[Message], bool]


class RouteResolver(Generic[T], metaclass=abc.ABCMeta):
    def store_route(self, handler: RequestHandler, match_type: T) -> None:
        raise NotImplementedError

    def retrieve_route(self, message: Message) -> RequestHandler | None:
        raise NotImplementedError


class StringDictionaryRouteResolver(RouteResolver[str]):
    def __init__(self, match_type_builder: Callable[[Message], str | None]):
        self._routes: dict[str, RequestHandler] = {}
        self._match_builder = match_type_builder

    def store_route(self, handler: RequestHandler, match_type: str):
        self._routes[match_type] = handler

    def retrieve_route(self, message: Message):
        match_data = self._match_builder(message)
        return self._routes.get(match_data) if match_data else None


class SqsRouter(Generic[T]):
    def __init__(
        self,
        route_resolver: RouteResolver[T],
        *,
        validator: RequestValidator | None = None,
    ):
        self._resolver = route_resolver
        self._validator = validator

    def run(self, event: LambdaSqsEvent):
        records = event["Records"]

        failures: list[str] = []

        for record in records:
            if not (message := create_high_level_message(record)):
                logger.critical(
                    "Could not parse message body; body: %s", record["body"]
                )
                continue
            try:
                if not self._validate_message(message):
                    continue
                completed_normally = self._run_route(message)
                if not completed_normally:
                    failures.append(record["messageId"])
            except Exception:
                logger.exception(
                    "Unhandled exception when handling an SQS event, entire body: %s",
                    record,
                )
                failures.append(record["messageId"])

        return {"batchItemFailures": _generate_batch_item_failures(failures)}

    def _validate_message(self, message: Message):
        if self._validator:
            return self._validator(message)
        return True

    def _run_route(self, message: Message):
        try:
            route_handler = self._resolver.retrieve_route(message)
        except KeyError:
            logger.info("Route could not be resolved...")
            return True
        else:
            if not route_handler:
                logger.info("Could not find route handler for %s", message.json_body)
                return True
            response = route_handler(message)

        return response

    def route(self, match_type: T):
        def decorator(f: RequestHandler):
            self._resolver.store_route(f, match_type)
            return f

        return decorator


def _generate_batch_item_failures(failed_ids: list[str]):
    return [{"itemIdentifier": id_} for id_ in failed_ids]


def create_high_level_message(record: SqsMessage):
    try:
        body_contents = json.loads(record["body"])
    except ValueError:
        try:
            body_contents = parse_qs(record["body"])
        except ValueError:
            return None
    return Message(
        body_contents,
        record["body"],
        record["messageAttributes"],
    )
