import logging

import boto3
from mypy_boto3_sns import SNSClient


logger = logging.getLogger(__name__)


class NotificationSender:
    def __init__(self, *, standard_topic: str, urgent_topic: str):
        self._sns: SNSClient = boto3.client("sns")  # type: ignore
        self._standard_topic = standard_topic
        self._urgent_topic = urgent_topic

    def send(self, message: str):
        self._publish(self._standard_topic, message)

    def send_urgent(self, message: str):
        self._publish(self._urgent_topic, message)

    def _publish(self, topic: str, message: str):
        try:
            self._sns.publish(TopicArn=topic, Message=message)
        except Exception:
            logger.exception("Failed to publish a message")
            # Send a metric filter metric here because we need to know right away
            # if this fails
