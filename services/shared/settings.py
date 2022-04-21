from typing import Any, Literal, Optional, TypedDict, cast

from shared.dynamo import DynamoAdapter


class UserSettings(TypedDict):
    use_24_hour_time: bool
    default_view: Literal["list", "calendar"]


DEFAULT_SETTINGS: UserSettings = {"use_24_hour_time": False, "default_view": "list"}


class SettingsAccessor:
    def __init__(self, settings_table_name: str):
        self._adapter = DynamoAdapter(settings_table_name)

    def get_settings(self, app_team_id: str):
        settings_data = self._adapter.read(
            {"name": "app_team_id", "value": app_team_id},
            {"name": "sort_key", "value": "settings"},
        )

        settings_data = cast(Optional[UserSettings], settings_data)

        return {
            **DEFAULT_SETTINGS,
            **(settings_data if settings_data is not None else {}),
        }

    def set_settings(self, app_team_id: str, settings: dict[str, Any]):
        self._adapter.update(
            {"name": "app_team_id", "value": app_team_id},
            {"name": "sort_key", "value": "settings"},
            {
                setting_name: setting_value
                for setting_name, setting_value in settings.items()
                if setting_name in DEFAULT_SETTINGS
            },
        )
