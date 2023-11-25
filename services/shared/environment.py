import os
from typing import cast

from shared.types import ApplicationStageName, EffectiveApplicationStageName


def require(environment_variable_name: str):
    try:
        return os.environ[environment_variable_name]
    except KeyError:
        raise RuntimeError(
            f'Required environment variable "{environment_variable_name}" is not defined'
        )


def get_application_stage_name():
    return cast(ApplicationStageName, require("STAGE"))


def get_effective_application_stage_name():
    return cast(EffectiveApplicationStageName, require("EFFECTIVE_STAGE"))
