from collections.abc import Iterable
import contextlib
import functools
from typing import Any, Literal, TypedDict, cast, get_args

from pytz import all_timezones_set

from shared.dynamo import DynamoAdapter, DynamoKey

ViewType = Literal["list", "calendar"]
VIEW_TYPES = get_args(ViewType)

ColorMode = Literal["light", "dark", "system"]
COLOR_MODES = get_args(ColorMode)

FirstDay = Literal["sunday", "monday"]
FIRST_DAYS = get_args(FirstDay)


class UserSettings(TypedDict):
    use_24_hour_time: bool
    default_view: ViewType
    has_seen_alpha_banner: bool
    timezone: str | None
    link_to_old_reddit: bool
    color_mode: ColorMode
    show_nsfw_in_autocomplete: bool
    censor_nsfw: bool
    show_nsfw_in_inspiration: bool
    first_day: FirstDay


def _is_bool(x: Any):
    return isinstance(x, bool)


def _in(collection: Iterable[Any], x: Any):
    return x in collection


def _is_timezone(x: Any):
    return x is None or x in all_timezones_set


DEFAULT_SETTINGS: UserSettings = {
    "use_24_hour_time": False,
    "default_view": "list",
    "has_seen_alpha_banner": False,
    "timezone": None,
    "link_to_old_reddit": False,
    "color_mode": "system",
    "show_nsfw_in_autocomplete": True,
    "censor_nsfw": True,
    "show_nsfw_in_inspiration": True,
    "first_day": "sunday",
}
VALIDATORS = {
    "use_24_hour_time": _is_bool,
    "default_view": functools.partial(_in, VIEW_TYPES),
    "has_seen_alpha_banner": _is_bool,
    "timezone": _is_timezone,
    "link_to_old_reddit": _is_bool,
    "color_mode": functools.partial(_in, COLOR_MODES),
    "show_nsfw_in_autocomplete": _is_bool,
    "censor_nsfw": _is_bool,
    "show_nsfw_in_inspiration": _is_bool,
    "first_day": functools.partial(_in, FIRST_DAYS),
}


_PARTITION_KEY_NAME = "entity_id"
_SORT_KEY_NAME = "sk"


class SettingsAccessor:
    def __init__(self, settings_table_adapter: DynamoAdapter):
        self._adapter = settings_table_adapter

    def get_settings(self, entity_id: str) -> UserSettings:
        settings_data = self._adapter.read(**_make_keys(entity_id), consistent=False)

        if settings_data:
            with contextlib.suppress(KeyError):
                del settings_data[_PARTITION_KEY_NAME]

            with contextlib.suppress(KeyError):
                del settings_data[_SORT_KEY_NAME]

        settings_data = cast(UserSettings | None, settings_data)

        return {
            **DEFAULT_SETTINGS,
            **(settings_data if settings_data is not None else {}),
        }  # type: ignore

    def set_settings(self, entity_id: str, settings: dict[str, Any]):
        values_to_update = {
            setting_name: setting_value
            for setting_name, setting_value in settings.items()
            if setting_name in DEFAULT_SETTINGS
            and VALIDATORS[setting_name](setting_value)
        }
        if not values_to_update:
            return
        self._adapter.update(
            **_make_keys(entity_id),
            values_to_update=values_to_update,
            strict_update=False,
        )


def _make_keys(principal_id: str) -> dict[str, DynamoKey]:
    return {
        "partition_key": {"name": _PARTITION_KEY_NAME, "value": principal_id},
        "sort_key": {"name": _SORT_KEY_NAME, "value": "settings"},
    }
