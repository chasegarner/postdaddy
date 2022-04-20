import logging
from typing import Any, Mapping, NamedTuple, Optional

from botocore.exceptions import ClientError
import boto3

from shared.types import DynamoFilter, DynamoKey


logger = logging.getLogger(__name__)


UpdateComponents = NamedTuple(
    "UpdateComponents",
    [
        ("expression", str),
        ("attribute_names", dict[str, str]),
        ("attribute_values", dict[str, Any]),
    ],
)


class DynamoAdapter:
    def __init__(self, table_name: str):
        dynamodb = boto3.resource("dynamodb")  # type: ignore
        self.table = dynamodb.Table(table_name)

    def read(self, partition_key: DynamoKey, sort_key: Optional[DynamoKey] = None):
        key = _build_keys(partition_key, sort_key)
        return self.table.get_item(Key=key).get("Item")

    def query(
        self,
        partition_key: DynamoKey,
        limit: Optional[int] = None,
        last_key: Optional[dict[str, str]] = None,
        index_name: Optional[str] = None,
        filter: Optional[DynamoFilter] = None,
        additional_attribute_values: Optional[dict[str, str]] = None,
        predicate_extension: Optional[str] = None,
        ascending: bool = True,
    ):
        if not additional_attribute_values:
            additional_attribute_values = {}
        if not predicate_extension:
            predicate_extension = ""
        kwargs = {}
        if limit:
            kwargs["Limit"] = limit
        if last_key:
            kwargs["ExclusiveStartKey"] = last_key
        if index_name:
            kwargs["IndexName"] = index_name
        if filter:
            attribute_values, filter_string = _build_filter_expression(filter)
            for key, value in attribute_values.items():
                additional_attribute_values[key] = value
            kwargs["FilterExpression"] = filter_string
        kwargs["ScanIndexForward"] = ascending
        return self.table.query(
            ExpressionAttributeValues={
                ":partition_key": partition_key["value"],
                **additional_attribute_values,
            },
            KeyConditionExpression=f"{partition_key['name']} = :partition_key {predicate_extension}",
            **kwargs,
        )

    def query_all(
        self,
        partition_key: DynamoKey,
        limit: Optional[int] = None,
        index_name: Optional[str] = None,
        filter: Optional[DynamoFilter] = None,
        additional_attribute_values: Optional[dict[str, str]] = None,
        predicate_extension: Optional[str] = None,
        ascending: bool = True,
    ):
        yield from self._query_all(
            partition_key,
            limit,
            index_name,
            filter,
            additional_attribute_values,
            predicate_extension,
            ascending,
        )

    def _query_all(
        self,
        partition_key: DynamoKey,
        limit: Optional[int] = None,
        index_name: Optional[str] = None,
        filter: Optional[DynamoFilter] = None,
        additional_attribute_values: Optional[dict[str, str]] = None,
        predicate_extension: Optional[str] = None,
        ascending: bool = True,
    ):
        if not additional_attribute_values:
            additional_attribute_values = {}
        if not predicate_extension:
            predicate_extension = ""
        kwargs = {}
        if limit:
            kwargs["Limit"] = limit
        if index_name:
            kwargs["IndexName"] = index_name
        if filter:
            attribute_values, filter_string = _build_filter_expression(filter)
            for key, value in attribute_values.items():
                additional_attribute_values[key] = value
            kwargs["FilterExpression"] = filter_string
        last_key: Optional[dict[str, str]] = None
        while True:
            if last_key:
                kwargs["ExclusiveStartKey"] = last_key
            current_set = self.table.query(
                ExpressionAttributeValues={
                    ":partition_key": partition_key["value"],
                    **additional_attribute_values,
                },
                KeyConditionExpression=f"{partition_key['name']} = :partition_key {predicate_extension}",
                **kwargs,
            )
            yield current_set["Items"]
            if not current_set["LastEvaluatedKey"]:
                break

    def query_begins_with(
        self,
        partition_key: DynamoKey,
        sort_key_name: str,
        sort_key_begins_with: str,
        limit: Optional[int] = None,
        last_key: Optional[dict[str, str]] = None,
        index_name: Optional[str] = None,
        filter: Optional[DynamoFilter] = None,
        ascending: bool = True,
    ):
        additional_attribute_values = {":sort_key": sort_key_begins_with}
        predicate_extension = f"AND begins_with ( {sort_key_name}, :sort_key )"
        return self.query(
            partition_key=partition_key,
            limit=limit,
            last_key=last_key,
            index_name=index_name,
            filter=filter,
            additional_attribute_values=additional_attribute_values,
            predicate_extension=predicate_extension,
            ascending=ascending,
        )

    def query_all_begins_with(
        self,
        partition_key: DynamoKey,
        sort_key_name: str,
        sort_key_begins_with: str,
        limit: Optional[int] = None,
        index_name: Optional[str] = None,
        filter: Optional[DynamoFilter] = None,
        ascending: bool = True,
    ):
        additional_attribute_values = {":sort_key": sort_key_begins_with}
        predicate_extension = f"AND begins_with ( {sort_key_name}, :sort_key )"
        return list(
            self.query_all(
                partition_key=partition_key,
                limit=limit,
                index_name=index_name,
                filter=filter,
                additional_attribute_values=additional_attribute_values,
                predicate_extension=predicate_extension,
                ascending=ascending,
            )
        )

    def write(self, formatted_item: Mapping[str, Any]):
        self.table.put_item(Item=formatted_item)

    def delete(self, partition_key: DynamoKey, sort_key: DynamoKey):
        primary_key = {
            partition_key["name"]: partition_key["value"],
            sort_key["name"]: sort_key["value"],
        }
        try:
            self.table.delete_item(Key=primary_key)
        except ClientError as exception:
            try:
                error = exception.response["Error"]
            except KeyError:
                pass
            else:
                try:
                    code = error["Code"]
                except KeyError:
                    pass
                else:
                    if code == "ValidationException":
                        raise LogicError("Key validation failed", exception)
            # if error := exception.response.get("Error"):
            #     if error.get("Code") == "ValidationException":
            #         raise LogicError("Key validation failed", exception)
            raise

    def update(
        self,
        partition_key: DynamoKey,
        sort_key: Optional[DynamoKey],
        values_to_update: dict[str, Any],
        strict_update: bool = False,
    ):
        if len(values_to_update) == 0:
            raise ValueError("Update statement should contain values to update")
        sort_key_name = sort_key["name"] if sort_key is not None else ""
        components = _build_update_components(
            values_to_update, {partition_key["name"], sort_key_name}
        )
        if strict_update:
            sort_key_eq = (
                f" and #{sort_key['name']} = :{sort_key['name']}" if sort_key else ""
            )
            kwargs = {
                "ConditionExpression": f"#{partition_key['name']} = :{partition_key['name']}{sort_key_eq}"
            }
            logger.warn("Here it is")
            logger.warn(kwargs["ConditionExpression"])
            logger.warn(components.attribute_names)
            logger.warn(components.attribute_values)
        else:
            kwargs = {}
        return self.table.update_item(
            Key=_build_keys(partition_key, sort_key),
            UpdateExpression=components.expression,
            ExpressionAttributeNames=components.attribute_names,
            ExpressionAttributeValues=components.attribute_values,
            ReturnValues="NONE",
            **kwargs,
        )

    def update_int_by_delta(
        self,
        partition_key: DynamoKey,
        sort_key: Optional[DynamoKey],
        value_to_update: str,
        delta_by: int,
        min_value: Optional[int] = None,
        initial_value: int = 0,
    ):
        attribute_values = {
            ":delta": delta_by,
            ":initial_value": initial_value,
        }
        if min_value:
            attribute_values[":min_value"] = min_value
            kwargs = {"ConditionExpression": "#field + :delta >= :min_value"}
        else:
            kwargs = {}
        return self.table.update_item(
            Key=_build_keys(partition_key, sort_key),
            UpdateExpression="SET #field = if_not_exists(#field, :initial_value) + :delta",
            ExpressionAttributeNames={"#field": value_to_update},
            ExpressionAttributeValues=attribute_values,
            ReturnValues="NONE",
            **kwargs,
        )

    def increment(
        self,
        partition_key: DynamoKey,
        sort_key: Optional[DynamoKey],
        value_to_increment: str,
    ):
        return self.update_int_by_delta(partition_key, sort_key, value_to_increment, 1)

    def decrement(
        self,
        partition_key: DynamoKey,
        sort_key: Optional[DynamoKey],
        value_to_decrement: str,
        min_value: Optional[int] = None,
    ):
        # TODO: min_value prevents bugs but it also hides them
        # TODO: min_value doesn't work
        return self.update_int_by_delta(
            partition_key, sort_key, value_to_decrement, -1, min_value
        )


def _build_keys(partition_key: DynamoKey, sort_key: Optional[DynamoKey] = None):
    key = {
        partition_key["name"]: partition_key["value"],
    }
    if sort_key:
        key[sort_key["name"]] = sort_key["value"]
    return key


def _build_update_components(values_to_update: dict[str, Any], key_names: set[str]):
    names = {f"#{key}": key for key in values_to_update.keys()}
    values = {f":{key}": value for key, value in values_to_update.items()}
    expression = ", ".join(
        f"#{key} = :{key}" for key in values_to_update.keys() if key not in key_names
    )
    return UpdateComponents(f"SET {expression}", names, values)


class InputError(Exception):
    pass


class LogicError(Exception):
    pass


def _build_filter_expression(filter: DynamoFilter):
    attributes: dict[str, str] = {}
    for value in filter["values"]:
        attributes[f":x{value}"] = value

    filter_string = f" {filter['condition']} ".join(
        [f"{filter['property_name']} = {item}" for item in attributes.keys()]
    )

    return attributes, filter_string
