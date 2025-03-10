import logging
from typing import TYPE_CHECKING, Final

import boto3

if TYPE_CHECKING:
    from mypy_boto3_sns import SNSClient


logger: Final = logging.getLogger(__name__)


class NotificationSender:
    def __init__(
        self, *, notification_topic_arn: str, alert_topic_arn: str, alarm_topic_arn: str
    ):
        self._sns: SNSClient = boto3.client("sns")
        self._notification_topic_arn = notification_topic_arn
        self._alert_topic_arn = alert_topic_arn
        self._alarm_topic_arn = alarm_topic_arn

    def send_notification(self, message: str):
        self._publish(self._notification_topic_arn, message)

    def send_alert(self, message: str):
        self._publish(self._alert_topic_arn, message)

    def send_alarm(self, message: str):
        self._publish(self._alarm_topic_arn, message)

    def _publish(self, topic: str, message: str):
        try:
            self._sns.publish(TopicArn=topic, Message=message)
        except Exception:
            logger.exception("Failed to publish a message")
