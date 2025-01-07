import logging
from typing import Final

_TRIGGER_PATTERN: Final = "29A7xJ_Uc_Np"

logger: Final = logging.getLogger(__name__)


def send_notification(message: str):
    logger.info("NOTIFICATION_TRIGGER_%s: %s", _TRIGGER_PATTERN, message)


def send_alert(message: str):
    logger.warning("ALERT_TRIGGER_%s: %s", _TRIGGER_PATTERN, message)


def send_alarm(message: str):
    logger.error("ALARM_TRIGGER_%s: %s", _TRIGGER_PATTERN, message)
