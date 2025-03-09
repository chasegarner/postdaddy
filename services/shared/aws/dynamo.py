from collections.abc import Callable, Generator, Iterable, Mapping, Sequence
from concurrent import futures
from dataclasses import dataclass
from decimal import Decimal
import itertools
import logging
from typing import Any, Final, NamedTuple, ReadOnly, TypedDict, TypeVar, cast

import boto3
from boto3.dynamodb.types import TypeSerializer
from botocore.exceptions import ClientError
from mypy_boto3_dynamodb.type_defs import TransactWriteItemTypeDef

from shared.aws.dynamo_expression import (
    AndExpression,
    DynamoDbBaseTypes,
    EqExpression,
    Expression,
    ExpressionData,
    build_expression,
)
from shared.metrics import MetricConstants, use_metrics
from shared.tc import trycast
from shared.util import make_short_uuid

logger: Final = logging.getLogger(__name__)


_QueryReturnType = Generator[
    dict[
        str,
        bytes
        | bytearray
        | str
        | int
        | Decimal
        | bool
        | set[int]
        | set[Decimal]
        | set[str]
        | set[bytes]
        | set[bytearray]
        | Sequence[Any]
        | Mapping[str, Any]
        | None,
    ],
]


_DeserializedDynamoTypes = (
    bytes
    | bytearray
    | str
    | int
    | Decimal
    | bool
    | set[int]
    | set[Decimal]
    | set[str]
    | set[bytes]
    | set[bytearray]
    | Sequence[Any]
    | Mapping[str, Any]
    | None
)

DynamoItemType = dict[str, _DeserializedDynamoTypes]


class UpdateComponents(NamedTuple):
    expression: str
    attribute_names: dict[str, str]
    attribute_values: dict[str, Any]


class DynamoKey(TypedDict):
    name: ReadOnly[str]
    value: ReadOnly[str]


class DynamoKeySet(TypedDict):
    partition_key: ReadOnly[DynamoKey]
    sort_key: ReadOnly[DynamoKey | None]


class QueryOpArgs(TypedDict):
    partition_key: ReadOnly[DynamoKey]
    index_name: ReadOnly[str | None]
    last_key: ReadOnly[Any | None]
    limit: ReadOnly[int | None]
    ascending: ReadOnly[bool]
    filter: ReadOnly[ExpressionData | None]
    additional_attribute_names: ReadOnly[dict[str, str]]
    additional_attribute_values: ReadOnly[dict[str, DynamoDbBaseTypes]]
    predicate_extension: ReadOnly[str]


class ParallelQueryOpArgs(TypedDict):
    partition_key: ReadOnly[DynamoKey]
    index_name: ReadOnly[str | None]
    limit: ReadOnly[int | None]
    ascending: ReadOnly[bool]
    filter: ReadOnly[ExpressionData | None]
    additional_attribute_names: ReadOnly[dict[str, str]]
    additional_attribute_value_ranges: ReadOnly[list[dict[str, DynamoDbBaseTypes]]]
    predicate_extension: ReadOnly[str]


@dataclass(frozen=True)
class QueryArgsBuilder:
    partition_key: DynamoKey
    limit: int | None = None
    last_key: Any | None = None
    index_name: str | None = None
    filter: Expression | None = None
    ascending: bool = True

    def all(self) -> QueryOpArgs:
        return {
            "partition_key": self.partition_key,
            "limit": self.limit,
            "last_key": self.last_key,
            "index_name": self.index_name,
            "filter": (
                build_expression(self.filter) if self.filter is not None else None
            ),
            "ascending": self.ascending,
            "additional_attribute_names": {},
            "additional_attribute_values": {},
            "predicate_extension": "",
        }

    def exact(self, sort_key_name: str, sort_key_value: str) -> QueryOpArgs:
        additional_attribute_values: dict[str, DynamoDbBaseTypes] = {
            ":sort_key": sort_key_value
        }
        _unused, _sort_key_attribute_name = _build_expression_attribute_name(
            sort_key_name
        )
        predicate_extension = f"AND {_sort_key_attribute_name} = :sort_key"
        return {
            "partition_key": self.partition_key,
            "limit": self.limit,
            "last_key": self.last_key,
            "index_name": self.index_name,
            "filter": (
                build_expression(self.filter) if self.filter is not None else None
            ),
            "ascending": self.ascending,
            "additional_attribute_names": {_sort_key_attribute_name: sort_key_name},
            "additional_attribute_values": additional_attribute_values,
            "predicate_extension": predicate_extension,
        }

    def begins_with(self, sort_key_name: str, sort_key_begins_with: str) -> QueryOpArgs:
        additional_attribute_values: dict[str, DynamoDbBaseTypes] = {
            ":sort_key": sort_key_begins_with
        }
        _unused, _sort_key_attribute_name = _build_expression_attribute_name(
            sort_key_name
        )
        predicate_extension = (
            f"AND begins_with ( {_sort_key_attribute_name}, :sort_key )"
        )
        return {
            "partition_key": self.partition_key,
            "limit": self.limit,
            "last_key": self.last_key,
            "index_name": self.index_name,
            "filter": (
                build_expression(self.filter) if self.filter is not None else None
            ),
            "ascending": self.ascending,
            "additional_attribute_names": {_sort_key_attribute_name: sort_key_name},
            "additional_attribute_values": additional_attribute_values,
            "predicate_extension": predicate_extension,
        }

    def begins_with_many(
        self, sort_key_name: str, sort_key_begins_with: list[str]
    ) -> ParallelQueryOpArgs:
        additional_attribute_values_list: list[dict[str, DynamoDbBaseTypes]] = [
            {":sort_key": item} for item in sort_key_begins_with
        ]
        _unused, _sort_key_attribute_name = _build_expression_attribute_name(
            sort_key_name
        )
        predicate_extension = (
            f"AND begins_with ( {_sort_key_attribute_name}, :sort_key )"
        )
        return {
            "partition_key": self.partition_key,
            "limit": self.limit,
            "index_name": self.index_name,
            "filter": (
                build_expression(self.filter) if self.filter is not None else None
            ),
            "ascending": self.ascending,
            "additional_attribute_names": {_sort_key_attribute_name: sort_key_name},
            "additional_attribute_value_ranges": additional_attribute_values_list,
            "predicate_extension": predicate_extension,
        }

    def between(self, sort_key_name: str, minimum: str, maximum: str) -> QueryOpArgs:
        additional_attribute_values: dict[str, DynamoDbBaseTypes] = {
            ":min": minimum,
            ":max": maximum,
        }
        _unused, _sort_key_attribute_name = _build_expression_attribute_name(
            sort_key_name
        )
        predicate_extension = f"AND {_sort_key_attribute_name} BETWEEN :min AND :max"
        return {
            "partition_key": self.partition_key,
            "limit": self.limit,
            "last_key": self.last_key,
            "index_name": self.index_name,
            "filter": (
                build_expression(self.filter) if self.filter is not None else None
            ),
            "ascending": self.ascending,
            "additional_attribute_names": {_sort_key_attribute_name: sort_key_name},
            "additional_attribute_values": additional_attribute_values,
            "predicate_extension": predicate_extension,
        }

    def between_many(
        self,
        sort_key_name: str,
        ranges: list[tuple[str, str]],
        range_prefix: str | None = None,
    ) -> ParallelQueryOpArgs:
        if range_prefix is None:
            range_prefix = ""
        additional_attribute_value_ranges: list[dict[str, DynamoDbBaseTypes]] = [
            {":min": f"{range_prefix}{minimum}", ":max": f"{range_prefix}{maximum}"}
            for minimum, maximum in ranges
        ]
        _unused, _sort_key_attribute_name = _build_expression_attribute_name(
            sort_key_name
        )
        predicate_extension = f"AND {_sort_key_attribute_name} BETWEEN :min AND :max"
        return {
            "partition_key": self.partition_key,
            "limit": self.limit,
            "index_name": self.index_name,
            "filter": (
                build_expression(self.filter) if self.filter is not None else None
            ),
            "ascending": self.ascending,
            "additional_attribute_names": {_sort_key_attribute_name: sort_key_name},
            "additional_attribute_value_ranges": additional_attribute_value_ranges,
            "predicate_extension": predicate_extension,
        }


T = TypeVar("T", bound=Mapping[str, Any])


class ShapeError(Exception):
    pass


class DynamoAdapter:
    def __init__(self, table_name: str):
        self._dynamodb = boto3.resource("dynamodb")
        # Maybe lazy initialize this...
        self._client = boto3.client("dynamodb")
        self._table_name = table_name
        self._table = self._dynamodb.Table(table_name)
        self._type_serializer = TypeSerializer()

    def read(
        self,
        partition_key: DynamoKey,
        sort_key: DynamoKey | None = None,
        *,
        consistent: bool = False,
    ):
        key = _build_keys(partition_key, sort_key)
        return self._table.get_item(Key=key, ConsistentRead=consistent).get("Item")

    def read_typed(
        self,
        keys: Mapping[str, Any],
        type_: type[T],
        *,
        consistent: bool = False,
    ) -> T | None:
        data = self._table.get_item(Key=keys, ConsistentRead=consistent).get("Item")
        if data is None:
            return None
        # TODO: Only run trycast in beta? And normal cast in prod? Or maybe emit a log error but keep going?
        ob = trycast(type_, data)
        if ob is None:
            logger.error(
                'Object retrieved from Dynamo does not match expected shape of "%s"; received <%s>',
                type_.__name__,
                data,
            )
        return cast(type_, ob)

    def read_from_index(
        self,
        *,
        index_name: str,
        partition_key: DynamoKey,
        sort_key: DynamoKey,
        type_: type[T],
        consistent: bool = False,
    ) -> T | None:
        args = QueryArgsBuilder(
            partition_key=partition_key, limit=1, index_name=index_name
        ).exact(sort_key_name=sort_key["name"], sort_key_value=sort_key["value"])
        result = self.query(args, consistent=consistent)["Items"]

        if len(result) < 1:
            return None

        return cast(type_, result[0])

    def batch_read(self, keys: list[Mapping[str, Any]], *, consistent: bool = False):
        # TODO: Strip duplicates in "keys" as a fallback incase the caller doesn't have duplicate key handling logic
        # Output a warning log to alert of duplicates
        return [
            item
            for sublist in self._batch_read(keys, consistent=consistent)
            for item in sublist
        ]

    def _batch_read(
        self,
        keys: list[Mapping[str, Any]],
        consistent: bool,  # noqa: FBT001
    ):
        for chunk in _chunk(keys, 100):
            yield self._batch_read_chunk(chunk, consistent=consistent)

    def _batch_read_chunk(
        self,
        keys: list[Mapping[str, Any]],
        consistent: bool,  # noqa: FBT001
    ):
        response = self._dynamodb.batch_get_item(
            RequestItems={
                self._table_name: {"Keys": keys, "ConsistentRead": consistent}
            },
        )
        return response["Responses"][self._table_name]

    def batch_read_parallel(
        self, keys: list[Mapping[str, Any]], *, consistent: bool = False
    ):
        with futures.ThreadPoolExecutor() as executor:
            results = executor.map(
                self._batch_read_chunk,
                # TODO: 100 is not always an appropriate chunk length for "keys"
                list(_chunk(keys, 100)),
                itertools.repeat(consistent),
                timeout=10,
            )

            return list(itertools.chain.from_iterable(results))

    def query(self, args: QueryOpArgs, *, consistent: bool = False):
        kwargs: dict[str, Any] = {}
        expression_attribute_names: dict[str, str] = {}
        if args["limit"]:
            kwargs["Limit"] = args["limit"]
        if args["last_key"]:
            kwargs["ExclusiveStartKey"] = args["last_key"]
        if args["index_name"]:
            kwargs["IndexName"] = args["index_name"]
        if args["filter"]:
            expression_attribute_names = args["filter"]["attribute_names"]
            additional_attribute_values = {
                **args["additional_attribute_values"],
                **args["filter"]["attribute_values"],
            }
            kwargs["FilterExpression"] = args["filter"]["expression_string"]
        else:
            additional_attribute_values = {**args["additional_attribute_values"]}
        kwargs["ScanIndexForward"] = args["ascending"]
        kwargs["ConsistentRead"] = consistent

        _unused, partition_key_attribute_name = _build_expression_attribute_name(
            args["partition_key"]["name"]
        )

        return self._table.query(
            ExpressionAttributeNames={
                **expression_attribute_names,
                **args["additional_attribute_names"],
                partition_key_attribute_name: args["partition_key"]["name"],
            },
            ExpressionAttributeValues={
                ":partition_key": args["partition_key"]["value"],
                **additional_attribute_values,
            },
            KeyConditionExpression=f"{partition_key_attribute_name} = :partition_key {args['predicate_extension']}",
            **kwargs,
        )

    def query_paginated(
        self,
        args: QueryOpArgs,
        page_size: int,
        *,
        key_names: set[str],
        filter_func: (
            Callable[[list[DynamoItemType]], list[DynamoItemType]] | None
        ) = None,
        consistent: bool = False,
    ):
        items_generator = self._items_generator(
            args, page_size, filter_func, consistent=consistent
        )
        items: list[DynamoItemType] = []

        while True:
            try:
                items.append(next(items_generator))
            except StopIteration as e:
                has_more = e.value
                break

        limited_items = items[: args["limit"]]

        if has_more or len(items) > len(limited_items):
            partition_key_name = args["partition_key"]["name"]
            last_evaluated_key = {
                partition_key_name: limited_items[-1][partition_key_name]
            }
            for name in key_names:
                last_evaluated_key[name] = limited_items[-1][name]
        else:
            last_evaluated_key = None
        next_args: QueryOpArgs | None = (
            {**args, "last_key": last_evaluated_key} if last_evaluated_key else None
        )
        return limited_items, next_args

    def _items_generator(
        self,
        args: QueryOpArgs,
        page_size: int,
        filter_func: Callable[[list[DynamoItemType]], list[DynamoItemType]] | None,
        *,
        consistent: bool,
    ) -> Generator[DynamoItemType, None, bool]:
        item_count = 0
        last_key = args["last_key"]
        while True:
            response = self.query(
                {**args, "limit": None, "last_key": last_key}, consistent=consistent
            )
            if filter_func:
                items = filter_func(response["Items"])
            else:
                items = response["Items"]
            for item in items:
                yield item
                item_count += 1
            if item_count > page_size:
                return True
            if item_count == page_size and "LastEvaluatedKey" in response:
                return True
            if item_count <= page_size and "LastEvaluatedKey" not in response:
                return False
            if item_count < page_size and "LastEvaluatedKey" in response:
                last_key = response["LastEvaluatedKey"]

    def query_all_parallel(
        self, args: ParallelQueryOpArgs, *, consistent: bool = False, task_name: str
    ) -> list[Any]:
        with futures.ThreadPoolExecutor() as executor:
            results = executor.map(
                self._query_all,
                [
                    {
                        "ascending": args["ascending"],
                        "filter": args["filter"],
                        "additional_attribute_names": args[
                            "additional_attribute_names"
                        ],
                        "additional_attribute_values": query_range,
                        "partition_key": args["partition_key"],
                        "predicate_extension": args["predicate_extension"],
                        "last_key": None,
                        "index_name": args["index_name"],
                        "limit": args["limit"],
                    }
                    for query_range in args["additional_attribute_value_ranges"]
                ],
                itertools.repeat(consistent),
                itertools.repeat(object=True),
                itertools.repeat(task_name),
                timeout=15,
            )

            return list(itertools.chain.from_iterable(list(results)))

    def query_all(self, args: QueryOpArgs, *, consistent: bool = False):
        return self._query_all(
            args, consistent=consistent, is_parallel=False, task_name=""
        )

    def _query_all(
        self,
        args: QueryOpArgs,
        consistent: bool,  # noqa: FBT001
        is_parallel: bool,  # noqa: FBT001
        task_name: str,
    ) -> _QueryReturnType:
        yield from self._query_all_impl(
            args, consistent=consistent, is_parallel=is_parallel, task_name=task_name
        )

    def _query_all_impl(
        self, args: QueryOpArgs, *, consistent: bool, is_parallel: bool, task_name: str
    ) -> _QueryReturnType:
        query_count = 0
        expression_attribute_names: dict[str, str] = {}
        kwargs: dict[str, Any] = {}
        if args["limit"]:
            kwargs["Limit"] = args["limit"]
        if args["index_name"]:
            kwargs["IndexName"] = args["index_name"]
        if args["filter"]:
            expression_attribute_names = args["filter"]["attribute_names"]
            additional_attribute_values = {
                **args["additional_attribute_values"],
                **args["filter"]["attribute_values"],
            }
            kwargs["FilterExpression"] = args["filter"]["expression_string"]
        else:
            additional_attribute_values = {
                **args["additional_attribute_values"],
            }
        kwargs["ConsistentRead"] = consistent
        last_key: dict[str, str] | None = None

        _unused, partition_key_attribute_name = _build_expression_attribute_name(
            args["partition_key"]["name"]
        )

        while True:
            query_count += 1
            if last_key:
                kwargs["ExclusiveStartKey"] = last_key
            current_set = self._table.query(
                ExpressionAttributeNames={
                    **expression_attribute_names,
                    **args["additional_attribute_names"],
                    partition_key_attribute_name: args["partition_key"]["name"],
                },
                ExpressionAttributeValues={
                    ":partition_key": args["partition_key"]["value"],
                    **additional_attribute_values,
                },
                KeyConditionExpression=f"{partition_key_attribute_name} = :partition_key {args['predicate_extension']}",
                **kwargs,
            )
            yield from current_set["Items"]
            if not current_set.get("LastEvaluatedKey"):
                break

        if is_parallel:
            # TODO: Add an alarm for performance monitoring.
            with use_metrics() as metrics:
                metrics.put_dimensions(
                    {
                        MetricConstants.OPERATION: "DynamoQueryAllParallel",
                        "TaskName": task_name,
                    }
                )
                metrics.put_metric("NestingLevel", query_count)

    def write(self, formatted_item: Mapping[str, Any]):
        self._table.put_item(Item=formatted_item)

    def write_strict(
        self,
        partition_key: DynamoKey,
        sort_key: DynamoKey | None,
        formatted_item: Mapping[str, Any],
        *,
        raise_error: bool = False,
    ):
        sort_key_eq = (
            f" AND attribute_not_exists({sort_key['name']})" if sort_key else ""
        )
        condition_expression = (
            f"attribute_not_exists({partition_key['name']}){sort_key_eq}"
        )
        full_item = {
            **formatted_item,
            partition_key["name"]: partition_key["value"],
        }
        if sort_key:
            full_item[sort_key["name"]] = sort_key["value"]
        try:
            self._table.put_item(
                Item=full_item, ConditionExpression=condition_expression
            )
        except self._client.exceptions.ConditionalCheckFailedException as e:
            if raise_error:
                raise ConditionError from e

    def batch_write(self, items: Iterable[Mapping[str, Any]]):
        with self._table.batch_writer() as writer:
            for item in items:
                writer.put_item(cast(dict[str, Any], item))

    def delete(self, partition_key: DynamoKey, sort_key: DynamoKey):
        primary_key = {
            partition_key["name"]: partition_key["value"],
            sort_key["name"]: sort_key["value"],
        }
        try:
            self._table.delete_item(Key=primary_key)
        except ClientError as exception:
            error = exception.response.get("Error")
            if error is not None:
                code = error.get("Code")
                if code == "ValidationException":
                    error_message = "Key validation failed"
                    raise LogicError(error_message, exception)
            raise

    def delete_with_partition_key_only(
        self, partition_key: DynamoKey, index: str | None = None
    ):
        primary_key = {
            partition_key["name"]: partition_key["value"],
        }
        kwargs: dict[str, Any] = {"IndexName": index} if index else {}
        self._table.delete_item(Key=primary_key, **kwargs)

    def delete_conditionally(
        self, partition_key: DynamoKey, sort_key: DynamoKey, condition: Expression
    ):
        primary_key = {
            partition_key["name"]: partition_key["value"],
            sort_key["name"]: sort_key["value"],
        }
        condition_expression = build_expression(condition)
        try:
            self._table.delete_item(
                Key=primary_key,
                ExpressionAttributeNames=condition_expression["attribute_names"],
                ExpressionAttributeValues=condition_expression["attribute_values"],
                ConditionExpression=condition_expression["expression_string"],
            )
        except self._client.exceptions.ConditionalCheckFailedException as e:
            raise ConditionError from e

    def batch_delete(self, items: Iterable[dict[str, Any]]):
        with self._table.batch_writer() as writer:
            for item in items:
                writer.delete_item(item)

    def query_batch_delete(self, args: QueryOpArgs, sort_key_name: str | None = None):
        # TODO: This method can't handle deleting from an index.
        items_to_delete = self.query_all(args)
        partition_key_name = args["partition_key"]["name"]
        self.batch_delete(
            [
                (
                    {
                        partition_key_name: item[partition_key_name],
                        sort_key_name: item[sort_key_name],
                    }
                    if sort_key_name
                    else {partition_key_name: item[partition_key_name]}
                )
                for item in items_to_delete
            ]
        )

    def update(
        self,
        partition_key: DynamoKey,
        sort_key: DynamoKey | None,
        values_to_update: dict[str, Any],
        *,
        strict_update: bool = False,
        merge_maps: bool = False,
    ):
        # TODO: If partition or sort key name appears in "values_to_update", do an invisible
        # get/delete/recreate.
        # if len(values_to_update) == 0:
        #     raise ValueError("Update statement should contain values to update")
        kwargs: dict[str, Any] = {}
        keys = (
            {partition_key["name"]}
            if sort_key is None
            else {partition_key["name"], sort_key["name"]}
        )
        update_components = _build_update_components(
            values_to_update,
            keys,
            merge_maps=merge_maps,
        )
        if strict_update:
            condition_expressions: list[Expression] = [
                EqExpression(partition_key["name"], partition_key["value"])
            ]
            if sort_key:
                condition_expressions.append(
                    EqExpression(sort_key["name"], sort_key["value"])
                )
            condition_components = build_expression(
                AndExpression(condition_expressions)
            )
            kwargs["ExpressionAttributeNames"] = {
                **update_components.attribute_names,
                **condition_components["attribute_names"],
            }
            kwargs["ExpressionAttributeValues"] = {
                **update_components.attribute_values,
                **condition_components["attribute_values"],
            }
            kwargs["ConditionExpression"] = condition_components["expression_string"]
        else:
            kwargs["ExpressionAttributeNames"] = update_components.attribute_names
            kwargs["ExpressionAttributeValues"] = update_components.attribute_values

        try:
            return self._table.update_item(
                Key=_build_keys(partition_key, sort_key),
                UpdateExpression=update_components.expression,
                ReturnValues="UPDATED_NEW",
                **kwargs,
            )
        except ClientError as e:
            if (
                (error := e.response.get("Error"))
                and (code := error.get("Code"))
                and code == "ConditionalCheckFailedException"
            ):
                raise ConditionError from e
            raise

    def update_if(
        self,
        partition_key: DynamoKey,
        *,
        sort_key: DynamoKey | None = None,
        values_to_update: dict[str, Any],
        condition: Expression,
        strict_update: bool = False,
        merge_maps: bool = False,
    ):
        if len(values_to_update) == 0:
            error_message = "Update statement should contain values to update"
            raise ValueError(error_message)
        sort_key_name = sort_key["name"] if sort_key is not None else ""
        update_components = _build_update_components(
            values_to_update,
            {partition_key["name"], sort_key_name},
            merge_maps=merge_maps,
        )
        if strict_update:
            strict_update_condition_expressions: list[Expression] = [
                EqExpression(partition_key["name"], partition_key["value"])
            ]
            if sort_key:
                strict_update_condition_expressions.append(
                    EqExpression(sort_key["name"], sort_key["value"])
                )
            condition_components = build_expression(
                AndExpression([*strict_update_condition_expressions, condition])
            )
        else:
            condition_components = build_expression(condition)
        try:
            return self._table.update_item(
                Key=_build_keys(partition_key, sort_key),
                UpdateExpression=update_components.expression,
                ConditionExpression=condition_components["expression_string"],
                ExpressionAttributeNames={
                    **update_components.attribute_names,
                    **condition_components["attribute_names"],
                },
                ExpressionAttributeValues={
                    **update_components.attribute_values,
                    **condition_components["attribute_values"],
                },
                ReturnValues="NONE",
            )
        except ClientError as e:
            if (
                (error := e.response.get("Error"))
                and (code := error.get("Code"))
                and code == "ConditionalCheckFailedException"
            ):
                raise ConditionError from e
            raise

    def update_int_by_delta(
        self,
        partition_key: DynamoKey,
        sort_key: DynamoKey | None,
        value_to_update: str,
        delta_by: int,
        initial_value: int = 0,
        *,
        strict_update: bool = False,
    ):
        return self.update_ints_by_delta(
            partition_key,
            sort_key,
            values_to_update={value_to_update: delta_by},
            initial_values={value_to_update: initial_value},
            strict_update=strict_update,
        )

    def update_ints_by_delta(
        self,
        partition_key: DynamoKey,
        sort_key: DynamoKey | None,
        values_to_update: dict[str, int],
        initial_values: dict[str, int] | None = None,
        *,
        strict_update: bool = False,
    ):
        if not values_to_update:
            return None

        update_attribute_values: dict[str, DynamoDbBaseTypes] = {}
        update_expression_parts: list[str] = []
        update_attribute_names: dict[str, str] = {}

        for i, (field, delta) in enumerate(values_to_update.items()):
            new_fields, field_placeholder = _build_expression_attribute_name(field)
            update_attribute_names.update(new_fields)

            delta_placeholder = f":delta{i}"
            initial_value_placeholder = f":initial_value{i}"

            update_expression_parts.append(
                f"{field_placeholder} = if_not_exists({field_placeholder}, {initial_value_placeholder}) + {delta_placeholder}"
            )
            update_attribute_values[delta_placeholder] = delta
            update_attribute_values[initial_value_placeholder] = (
                initial_values.get(field, 0) if initial_values else 0
            )

        update_expression = ", ".join(update_expression_parts)

        if strict_update:
            strict_update_condition_expressions: list[Expression] = [
                EqExpression(partition_key["name"], partition_key["value"])
            ]
            if sort_key:
                strict_update_condition_expressions.append(
                    EqExpression(sort_key["name"], sort_key["value"])
                )
            condition_components = build_expression(
                AndExpression(strict_update_condition_expressions)
            )
            all_attribute_names = {
                **update_attribute_names,
                **condition_components["attribute_names"],
            }
            all_attribute_values = {
                **update_attribute_values,
                **condition_components["attribute_values"],
            }
            kwargs: dict[str, Any] = {
                "ConditionExpression": condition_components["expression_string"]
            }
        else:
            all_attribute_names = update_attribute_names
            all_attribute_values = update_attribute_values
            kwargs = {}

        try:
            return self._table.update_item(
                Key=_build_keys(partition_key, sort_key),
                UpdateExpression=f"SET {update_expression}",
                ExpressionAttributeNames=all_attribute_names,
                ExpressionAttributeValues=all_attribute_values,
                ReturnValues="NONE",
                **kwargs,
            )
        except self._client.exceptions.ConditionalCheckFailedException as e:
            raise ConditionError from e

    def increment(
        self,
        partition_key: DynamoKey,
        sort_key: DynamoKey | None,
        value_to_increment: str,
        *,
        strict_update: bool = False,
    ):
        return self.update_int_by_delta(
            partition_key, sort_key, value_to_increment, 1, strict_update=strict_update
        )

    def increment_many(
        self,
        partition_key: DynamoKey,
        sort_key: DynamoKey | None,
        values_to_increment: list[str],
        *,
        strict_update: bool = False,
    ):
        return self.update_ints_by_delta(
            partition_key,
            sort_key,
            {value: 1 for value in values_to_increment},
            strict_update=strict_update,
        )

    def decrement(
        self,
        partition_key: DynamoKey,
        sort_key: DynamoKey | None,
        value_to_decrement: str,
        *,
        strict_update: bool = False,
    ):
        # TODO: min_value prevents bugs but it also hides them
        # TODO: min_value doesn't work
        return self.update_int_by_delta(
            partition_key, sort_key, value_to_decrement, -1, strict_update=strict_update
        )

    def decrement_many(
        self,
        partition_key: DynamoKey,
        sort_key: DynamoKey | None,
        values_to_increment: list[str],
        *,
        strict_update: bool = False,
    ):
        return self.update_ints_by_delta(
            partition_key,
            sort_key,
            {value: -1 for value in values_to_increment},
            strict_update=strict_update,
        )

    def update_string_set(
        self,
        partition_key: DynamoKey,
        sort_key: DynamoKey | None,
        set_name: str,
        items_to_add: set[str] | None,
        items_to_delete: set[str] | None,
    ):
        if items_to_add and items_to_delete:
            update_expression = "ADD #the_set :add DELETE #the_set :delete"
            expression_attribute_values = {
                ":add": items_to_add,
                ":delete": items_to_delete,
            }
        elif items_to_add:
            update_expression = "ADD #the_set :add"
            expression_attribute_values = {
                ":add": items_to_add,
            }
        elif items_to_delete:
            update_expression = "DELETE #the_set :delete"
            expression_attribute_values = {
                ":delete": items_to_delete,
            }
        else:
            return None
        return self._table.update_item(
            Key=_build_keys(partition_key, sort_key),
            UpdateExpression=update_expression,
            ExpressionAttributeNames={"#the_set": set_name},
            ExpressionAttributeValues=expression_attribute_values,
            ReturnValues="NONE",
        )

    def remove_keys(
        self,
        partition_key: DynamoKey,
        sort_key: DynamoKey | None,
        value_to_update: str,
        keys_to_remove: list[str],
    ):
        if not keys_to_remove:
            return None

        # Constructing UpdateExpression and ExpressionAttributeNames
        update_expression_parts: list[str] = []
        expression_attribute_names = {"#field": value_to_update}
        for i, key in enumerate(keys_to_remove):
            placeholder = f"key{i}"
            update_expression_parts.append(f"#field.#{placeholder}")
            expression_attribute_names[f"#{placeholder}"] = key

        update_expression = "REMOVE " + ", ".join(update_expression_parts)

        return self._table.update_item(
            Key=_build_keys(partition_key, sort_key),
            UpdateExpression=update_expression,
            ExpressionAttributeNames=expression_attribute_names,
            ReturnValues="NONE",
        )

    def transact(
        self,
        *,
        put: Iterable[tuple[str, Mapping[str, Any]]] | None = None,
        update: Iterable[tuple[DynamoKeySet, Mapping[str, Any]]] | None = None,
        delete: Iterable[DynamoKeySet] | None = None,
        update_merge_maps: bool = False,
    ):
        put_items = (
            [self._build_put_transaction_item(item) for item in put] if put else []
        )
        update_items = (
            [
                self._build_update_transaction_item(item, merge_maps=update_merge_maps)
                for item in update
            ]
            if update
            else []
        )
        delete_items = (
            [self._build_delete_transaction_item(keys) for keys in delete]
            if delete
            else []
        )

        try:
            self._client.transact_write_items(
                TransactItems=[*put_items, *update_items, *delete_items]
            )
        # TODO
        except (
            self._client.exceptions.TransactionCanceledException,
            self._client.exceptions.TransactionConflictException,
        ):
            raise TransactionError

    def _build_put_transaction_item(
        self, item: tuple[str, Mapping[str, Any]]
    ) -> TransactWriteItemTypeDef:
        partition_key_name, item_contents = item
        return {
            "Put": {
                "TableName": self._table_name,
                "ConditionExpression": f"attribute_not_exists({partition_key_name})",
                "Item": self._serialize_dynamo_types(item_contents),
            }
        }

    def _build_update_transaction_item(
        self, item: tuple[DynamoKeySet, Mapping[str, Any]], *, merge_maps: bool
    ) -> TransactWriteItemTypeDef:
        keys, items_to_update = item
        set_of_key_names = {keys["partition_key"]["name"]}
        if sort_key := keys["sort_key"]:
            set_of_key_names.add(sort_key["name"])
        components = _build_update_components(
            items_to_update, set_of_key_names, merge_maps=merge_maps
        )
        return {
            "Update": {
                "TableName": self._table_name,
                "Key": self._serialize_dynamo_types(
                    _build_keys(keys["partition_key"], keys["sort_key"])
                ),
                "UpdateExpression": components.expression,
                "ExpressionAttributeNames": components.attribute_names,
                "ExpressionAttributeValues": self._serialize_dynamo_types(
                    components.attribute_values
                ),
            }
        }

    def _build_delete_transaction_item(
        self, key_set: DynamoKeySet
    ) -> TransactWriteItemTypeDef:
        return {
            "Delete": {
                "TableName": self._table_name,
                "Key": self._serialize_dynamo_types(
                    _build_keys(key_set["partition_key"], key_set["sort_key"])
                ),
                "ConditionExpression": f"attribute_exists({key_set['partition_key']['name']})",
            }
        }

    def _serialize_dynamo_types(self, item: Mapping[str, Any]):
        return {k: self._type_serializer.serialize(v) for k, v in item.items()}


# TODO: A hyphen or dot in the key name will break this and other key/value building
def _build_keys(partition_key: DynamoKey, sort_key: DynamoKey | None = None):
    key = {
        partition_key["name"]: partition_key["value"],
    }
    if sort_key:
        key[sort_key["name"]] = sort_key["value"]
    return key


def _build_update_components(
    values_to_update: Mapping[str, Any], key_names: set[str], *, merge_maps: bool
):
    names, values, expressions = _build_expression_attributes(
        values_to_update, key_names, merge_maps=merge_maps
    )
    expression = ", ".join(expressions)
    return UpdateComponents(f"SET {expression}", names, values)


def _build_expression_attributes(
    attributes: Mapping[str, DynamoDbBaseTypes],
    key_names: set[str],
    *,
    merge_maps: bool,
    prefix: str = "",
):
    names: dict[str, str] = {}
    values: dict[str, DynamoDbBaseTypes] = {}
    expressions: list[str] = []

    for key, value in attributes.items():
        if key in key_names:
            continue
        name = _build_unique_attribute_template(key)
        if merge_maps and isinstance(value, Mapping):
            names[f"#{name}"] = key
            sub_prefix = f"{prefix}#{name}."
            sub_names, sub_values, sub_expressions = _build_expression_attributes(
                value, key_names, merge_maps=merge_maps, prefix=sub_prefix
            )
            names.update(sub_names)
            values.update(sub_values)
            expressions.extend(sub_expressions)
        else:
            names[f"#{name}"] = key
            values[f":{name}"] = value
            expressions.append(f"{prefix}#{name} = :{name}")

    return names, values, expressions


def _build_unique_attribute_template(field_name: str):
    return f"{field_name}_{make_short_uuid()}"


def _build_expression_attribute_name(field_name: str):
    field_and_subfields = field_name.split(".")
    names = {
        f"#{_build_unique_attribute_template(field)}": field
        for field in field_and_subfields
    }
    placeholder = ".".join(names)
    return names, placeholder


class InputError(Exception):
    pass


class LogicError(Exception):
    pass


class TransactionError(Exception):
    pass


class ConditionError(Exception):
    pass


U = TypeVar("U")


def _chunk(list_to_chunk: list[U], chunk_size: int) -> Generator[list[U]]:
    for i in range(0, len(list_to_chunk), chunk_size):
        yield list_to_chunk[i : i + chunk_size]
