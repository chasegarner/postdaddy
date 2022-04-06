import json

# TODO: Use asyncpraw for better performance
import praw
from praw import exceptions
from prawcore import pc_exceptions


from shared.dynamo import DynamoAdapter
from shared.reddit.authorization import RedditConnectionsAccessor
from shared.secret import get_secret
from shared.types import LambdaContext, LambdaSqsEvent
from shared.util import require


AUTHORIZATION_TABLE_NAME = require("AUTHORIZATION_TABLE_NAME")
DEBUG = require("STAGE") != "prod"
REDDIT_SECRET_NAME = require("REDDIT_SECRET_NAME")


def handler(event: LambdaSqsEvent, _context: LambdaContext):
    records = event["Records"]

    application_secrets = get_secret(REDDIT_SECRET_NAME)

    auth_table_client = DynamoAdapter(AUTHORIZATION_TABLE_NAME)

    failures: list[str] = []

    accessor = RedditConnectionsAccessor()

    for record in records:
        body = json.loads(record["body"])
        queue_attributes = record["attributes"]
        message_attributes = record["messageAttributes"]
        try:
            access_token = accessor.get_access_token()
            _post_to_reddit(application_secrets, body)
        except Exception as e:
            # TODO: Log/metric
            print(e)
            failures.append(record["messageId"])

    return {"batchItemFailures": _generate_batch_item_failures(failures)}


def _post_to_reddit(auth_secrets, body):
    # Should also probably update the Dynamo record here...
    client = praw.Reddit(
        client_id=auth_secrets["client_id"],
        client_secret=auth_secrets["client_id"],
        user_agent="web:scheduled-poster:v0.1.0 (by /u/chasegarner)",
        refresh_token=refresh_token,
    )
    subreddit = client.subreddit(body["subreddit"])
    formatted_post = _format_post_for_praw(body, subreddit)

    try:
        submission = subreddit.submit(**formatted_post)
    except (pc_exceptions.PrawcoreException, exceptions.PRAWException) as e:
        update_status(user_id, post_id, "FAILURE", reason="")
        raise RuntimeError("Failed to post to reddit", e)

    if body["original_content"]:
        submission.mod.set_original_content()

    update_status(user_id, post_id, "SUCCESS")


def _generate_batch_item_failures(failed_ids):
    return [{"itemIdentifier": id_} for id_ in failed_ids]


def _get_access_token_for_user(client, application_id, user_id, reddit_username):
    record = client.read(
        {
            "ApplicationUserId": f"{application_id}_{user_id}",
            "Resource": f"reddit_{reddit_username}",
        }
    )
    # access_token = response["access_token"]
    # if is_expired(access_token):
    #     access_token = request_new_token(response["RefreshToken"])
    #     replace_in_database(access_token)
    return record["RefreshToken"]


{"ApplicationUserId": "of-tools_uuid", "SKey": "subscription"}


def _format_post_for_praw(dynamo_formatted_post, subreddit):
    post_content = {
        "title": dynamo_formatted_post["title"],
        "nsfw": dynamo_formatted_post["nsfw"],
        "spoiler": dynamo_formatted_post["spoilers"],
        "send_replies": dynamo_formatted_post["send_replies_to_inbox"],
    }
    if content := dynamo_formatted_post.get("content"):
        post_content["selftext"] = content
    if link := dynamo_formatted_post.get("link"):
        post_content["url"] = link
    if flair_content := dynamo_formatted_post.get("flair"):
        post_content["flair_id"] = _resolve_flair_id(flair_content, subreddit)


def _resolve_flair_id(flair_content, subreddit):
    try:
        choices = list(subreddit.flair.link_templates.user_selectable())
    except (pc_exceptions.PrawcoreException, exceptions.PRAWException) as e:
        raise RuntimeError("Failed to get possible subreddit flairs", e)
    try:
        return next(x for x in choices if x["flair_text"] == flair_content)[
            "flair_template_id"
        ]
    except Exception as e:
        # TODO: Add caveat output id
        return None
