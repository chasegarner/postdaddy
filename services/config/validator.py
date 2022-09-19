import base64
import json
import logging
from typing import Any, TypedDict

from trycast import trycast  # type: ignore

from shared.config import RootConfig


logger = logging.getLogger(__name__)
logging.getLogger().setLevel(logging.INFO)


class ConfigValidationEvent(TypedDict):
    content: str
    uri: str  # eg: codepipeline://AgentConfigurationPipeline
    applicationId: str  # eg: guvzhp7
    configurationProfileId: str  # eg: 4gfokpi
    configurationVersion: str  # UUID


def handler(event: ConfigValidationEvent, _context: Any):
    decoded_content = base64.b64decode(event["content"])
    logger.info("Decoded config is: %s", decoded_content)

    deserialized_config = json.loads(decoded_content)

    # TODO: This validation might be a little too agressive (eg: extra values, enums, etc)
    config = trycast(RootConfig, deserialized_config)
    if not config:
        raise RuntimeError("Config doesn't match the schema")
