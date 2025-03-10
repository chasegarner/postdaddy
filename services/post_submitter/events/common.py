from collections.abc import Mapping
from http import HTTPStatus
import logging
from typing import TYPE_CHECKING, Final, Literal, NotRequired, ReadOnly, TypedDict, cast

from asyncpraw import Reddit, exceptions as praw_exceptions, models as praw_models
from asyncprawcore import exceptions as prawcore_exceptions

from post_submitter.prawwrap import MetricsOperation, get_reddit_operation_metrics
from shared.metrics import MetricConstants

if TYPE_CHECKING:
    import aiohttp
    from asyncpraw.models.reddit.submission import SubmissionModeration
    from asyncpraw.models.reddit.subreddit import (
        SubredditFlair,
        SubredditLinkFlairTemplates,
    )


logger: Final = logging.getLogger(__name__)


class PrawSubmitArgumentsBase(TypedDict):
    title: ReadOnly[str]
    send_replies: ReadOnly[bool]
    nsfw: ReadOnly[bool]
    spoiler: ReadOnly[bool]
    flair_id: NotRequired[str]  # Whitelisted


class PrawSubmitTextContentArguments(PrawSubmitArgumentsBase):
    selftext: ReadOnly[str]


class PrawSubmitLinkContentArguments(PrawSubmitArgumentsBase):
    url: ReadOnly[str]


class PrawSubmitImageArguments(PrawSubmitArgumentsBase):
    image_path: ReadOnly[str]


class PrawSubmitVideoArguments(PrawSubmitArgumentsBase):
    video_path: ReadOnly[str]
    videogif: ReadOnly[bool]
    thumbnail_path: ReadOnly[str]


PrawSubmitArguments = (
    PrawSubmitTextContentArguments
    | PrawSubmitLinkContentArguments
    | PrawSubmitImageArguments
    | PrawSubmitVideoArguments
)


class _Success(TypedDict):
    type: ReadOnly[Literal["success"]]


class _Error(TypedDict):
    type: ReadOnly[Literal["error"]]


class _Failure(_Error):
    code: ReadOnly[Literal["failure"]]
    exception: ReadOnly[Exception]


class _TransientFailure(_Error):
    code: ReadOnly[Literal["transient_failure"]]


class _RevokedToken(_Error):
    code: ReadOnly[Literal["revoked_token"]]


_InitializeClientResult = _Success | _Failure | _TransientFailure | _RevokedToken


async def initialize_client(
    client: Reddit,
    entity_id: str,
    account_name: str,
) -> _InitializeClientResult:
    async with get_reddit_operation_metrics(
        operation_name="AuthorizeSession",
        method_name="Reddit.auth.scopes",
        properties={
            MetricConstants.ENTITY_ID: entity_id,
            MetricConstants.SERVICE_ACCOUNT_NAME: account_name,
        },
    ) as metrics_operation:
        try:
            # This initializes the client so that authentication errors are handled before running the event.
            await client.auth.scopes()
        except (
            praw_exceptions.AsyncPRAWException,
            prawcore_exceptions.AsyncPrawcoreException,
        ) as err:
            if isinstance(err, prawcore_exceptions.ResponseException):
                response: aiohttp.ClientResponse = err.response
                if response.status == HTTPStatus.BAD_REQUEST:
                    metrics_operation.put_metric(err.__class__.__name__, 1)
                    metrics_operation.put_metric("RevokedTokenFailure", 1)
                    metrics_operation.set_property(
                        MetricConstants.STATUS_CODE, response.status
                    )
                    logger.info(
                        "Reddit token was revoked for %s",
                        metrics_operation.metric_properties,
                    )
                    return {"type": "error", "code": "revoked_token"}
            return await _handle_default_praw_exception(metrics_operation, err)
        except Exception as err:
            return _handle_default_non_praw_exception(metrics_operation, err)
        else:
            metrics_operation.put_metric(MetricConstants.SUCCESS, 1)
    return {"type": "success"}


class _LoadSubredditSuccess(_Success):
    subreddit: ReadOnly[praw_models.Subreddit]


class _LoadSubredditUserNotAuthorizedError(_Error):
    code: ReadOnly[Literal["user_not_authorized"]]


class _LoadSubredditNoExistError(_Error):
    code: ReadOnly[Literal["subreddit_noexist"]]


_LoadSubredditResult = (
    _LoadSubredditSuccess
    | _Failure
    | _TransientFailure
    | _LoadSubredditUserNotAuthorizedError
    | _LoadSubredditNoExistError
)


async def load_subreddit(
    client: Reddit, subreddit_name: str, *, entity_id: str, account_name: str
) -> _LoadSubredditResult:
    subreddit = await client.subreddit(subreddit_name)
    async with get_reddit_operation_metrics(
        operation_name="LoadSubredditInfo",
        method_name="Subreddit.load",
        properties={
            MetricConstants.ENTITY_ID: entity_id,
            MetricConstants.SERVICE_ACCOUNT_NAME: account_name,
            "SubredditName": subreddit_name,
        },
    ) as metrics_operation:
        try:
            await subreddit.load()
        except (
            praw_exceptions.AsyncPRAWException,
            prawcore_exceptions.AsyncPrawcoreException,
        ) as err:
            if isinstance(err, prawcore_exceptions.ResponseException):
                response: aiohttp.ClientResponse = err.response
                match response.status:
                    case 403:
                        metrics_operation.put_metric(err.__class__.__name__, 1)
                        metrics_operation.put_metric("UserNotAuthorizedForSubreddit", 1)
                        logger.warning(
                            "Reddit account %s (entity %s) is not authorized to post to subreddit r/%s",
                            account_name,
                            entity_id,
                            subreddit_name,
                        )
                        return {"type": "error", "code": "user_not_authorized"}
                    case 302 | 400 | 404:
                        metrics_operation.put_metric(err.__class__.__name__, 1)
                        metrics_operation.put_metric("SubredditNotFound", 1)
                        logger.warning(
                            "Reddit account %s (entity %s) attempted to post to subreddit r/%s, but it doesn't exist",
                            account_name,
                            entity_id,
                            subreddit_name,
                        )
                        return {"type": "error", "code": "subreddit_noexist"}
                    case _:
                        pass
            return await _handle_default_praw_exception(metrics_operation, err)
        except Exception as err:
            return _handle_default_non_praw_exception(metrics_operation, err)
        else:
            metrics_operation.put_metric(MetricConstants.SUCCESS, 1)
    return {"type": "success", "subreddit": subreddit}


class _GetPostFlairSuccess(_Success):
    choices: ReadOnly[list[dict[str, str | bool]]]


_GetPostFlairResult = _GetPostFlairSuccess | _Failure | _TransientFailure


async def get_post_flair(
    subreddit: praw_models.Subreddit, entity_id: str, account_name: str
) -> _GetPostFlairResult:
    # We assumer that the subreddit is already fetched
    flair: SubredditFlair = subreddit.flair
    link_templates: SubredditLinkFlairTemplates = flair.link_templates
    async with get_reddit_operation_metrics(
        operation_name="GetPostFlair",
        method_name="SubredditLinkFlairTemplates.user_selectable",
        properties={
            MetricConstants.ENTITY_ID: entity_id,
            MetricConstants.SERVICE_ACCOUNT_NAME: account_name,
        },
    ) as metrics_operation:
        try:
            choices = [
                flair_obj async for flair_obj in link_templates.user_selectable()
            ]
        except (
            praw_exceptions.AsyncPRAWException,
            prawcore_exceptions.AsyncPrawcoreException,
        ) as err:
            return await _handle_default_praw_exception(metrics_operation, err)
        except Exception as err:
            return _handle_default_non_praw_exception(metrics_operation, err)
        else:
            metrics_operation.put_metric(MetricConstants.SUCCESS, 1)
    return {"type": "success", "choices": choices}


class _SubmissionSuccess(TypedDict):
    type: ReadOnly[Literal["success"]]
    submission: ReadOnly[praw_models.Submission]


class _SubmissionCodesFailure(_Error):
    code: ReadOnly[Literal["failure-codes"]]
    codes: ReadOnly[list[str]]
    exception: ReadOnly[praw_exceptions.RedditAPIException]


_SubmissionFailure = _SubmissionCodesFailure | _Failure | _TransientFailure
_SubmissionResult = _SubmissionSuccess | _SubmissionFailure


async def submit_post(
    subreddit: praw_models.Subreddit,
    submission_arguments: PrawSubmitArguments,
    metric_properties: Mapping[str, str],
) -> _SubmissionResult:
    if "image_path" in submission_arguments:
        return await _submit_image_post(
            subreddit, submission_arguments, metric_properties
        )
    elif "video_path" in submission_arguments:
        return await _submit_video_post(
            subreddit, submission_arguments, metric_properties
        )
    return await _submit_text_post(subreddit, submission_arguments, metric_properties)


async def _submit_image_post(
    subreddit: praw_models.Subreddit,
    submission_arguments: PrawSubmitImageArguments,
    metric_properties: Mapping[str, str],
) -> _SubmissionResult:
    async with get_reddit_operation_metrics(
        operation_name="SubmitImage",
        method_name="Subreddit.submit_image",
        properties=metric_properties,
    ) as metrics_operation:
        try:
            submission = cast(
                praw_models.Submission,
                await subreddit.submit_image(**submission_arguments),
            )
        except praw_exceptions.RedditAPIException as e:
            return _handle_submission_reddit_api_exception(metrics_operation, e)
        except (
            praw_exceptions.AsyncPRAWException,
            prawcore_exceptions.AsyncPrawcoreException,
        ) as err:
            return await _handle_default_praw_exception(metrics_operation, err)
        except TypeError:
            # Workaround for when PRAW receives a bad response from a media upload attempt (in models/reddit/subreddit:_parse_xml_response)
            # TypeError: "a bytes-like object is required, not 'method'"
            return {"type": "error", "code": "transient_failure"}
        except Exception as err:
            return _handle_default_non_praw_exception(metrics_operation, err)
        else:
            metrics_operation.put_metric(MetricConstants.SUCCESS, 1)

    return {"type": "success", "submission": submission}


async def _submit_video_post(
    subreddit: praw_models.Subreddit,
    submission_arguments: PrawSubmitVideoArguments,
    metric_properties: Mapping[str, str],
) -> _SubmissionResult:
    async with get_reddit_operation_metrics(
        operation_name="SubmitVideo",
        method_name="Subreddit.submit_video",
        properties=metric_properties,
    ) as metrics_operation:
        try:
            submission = cast(
                praw_models.Submission,
                await subreddit.submit_video(**submission_arguments),
            )
        except praw_exceptions.RedditAPIException as e:
            return _handle_submission_reddit_api_exception(metrics_operation, e)
        except (
            praw_exceptions.AsyncPRAWException,
            prawcore_exceptions.AsyncPrawcoreException,
        ) as err:
            return await _handle_default_praw_exception(metrics_operation, err)
        except TypeError:
            # Workaround for when PRAW receives a bad response from a media upload attempt (in models/reddit/subreddit:_parse_xml_response)
            # TypeError: "a bytes-like object is required, not 'method'"
            return {"type": "error", "code": "transient_failure"}
        except Exception as err:
            return _handle_default_non_praw_exception(metrics_operation, err)
        else:
            metrics_operation.put_metric(MetricConstants.SUCCESS, 1)

    return {"type": "success", "submission": submission}


async def _submit_text_post(
    subreddit: praw_models.Subreddit,
    submission_arguments: (
        PrawSubmitTextContentArguments | PrawSubmitLinkContentArguments
    ),
    metric_properties: Mapping[str, str],
) -> _SubmissionResult:
    async with get_reddit_operation_metrics(
        operation_name="SubmitTextOrLink",
        method_name="Subreddit.submit",
        properties=metric_properties,
    ) as metrics_operation:
        try:
            # This if statement is here to satisfy the type-checker
            if "url" in submission_arguments:
                submission = await subreddit.submit(**submission_arguments)
            else:
                submission = await subreddit.submit(**submission_arguments)
        except praw_exceptions.RedditAPIException as e:
            return _handle_submission_reddit_api_exception(metrics_operation, e)
        except (
            praw_exceptions.AsyncPRAWException,
            prawcore_exceptions.AsyncPrawcoreException,
        ) as err:
            return await _handle_default_praw_exception(metrics_operation, err)
        except Exception as err:
            return _handle_default_non_praw_exception(metrics_operation, err)
        else:
            metrics_operation.put_metric(MetricConstants.SUCCESS, 1)

    return {"type": "success", "submission": submission}


def _handle_submission_reddit_api_exception(
    metrics_operation: MetricsOperation, exception: praw_exceptions.RedditAPIException
) -> _SubmissionFailure:
    metrics_operation.put_metric(exception.__class__.__name__, 1)
    # TODO: Differentiate between retryable (rate limit) errors and non-retryable errors
    metrics_operation.put_metric("PostError", 1)
    error_codes = [error.error_type for error in exception.items]
    return {
        "type": "error",
        "code": "failure-codes",
        "codes": error_codes,
        "exception": exception,
    }


class _SetOcOnPostDisallowedError(_Error):
    code: ReadOnly[Literal["disallowed"]]


_SetOcFlagOnPostResult = (
    _Success | _Failure | _TransientFailure | _SetOcOnPostDisallowedError
)


async def set_oc_flag_on_post(
    submission: praw_models.Submission,
    principal_id: str,
    account_name: str,
    post_id: str,
) -> _SetOcFlagOnPostResult:
    # We assume that the submission passed in is already fetched
    sub_moderation: SubmissionModeration = submission.mod
    async with get_reddit_operation_metrics(
        operation_name="SetOriginalContent",
        method_name="SubmissionModeration.set_original_content",
        properties={
            MetricConstants.PRINCIPAL_ID: principal_id,
            MetricConstants.SERVICE_ACCOUNT_NAME: account_name,
            MetricConstants.POST_ID: post_id,
            MetricConstants.REDDIT_CONTENT_ID: submission.id,
        },
    ) as metrics_operation:
        try:
            await sub_moderation.set_original_content()
        except (
            praw_exceptions.AsyncPRAWException,
            prawcore_exceptions.AsyncPrawcoreException,
        ) as err:
            if isinstance(err, prawcore_exceptions.ResponseException):
                response: aiohttp.ClientResponse = err.response
                if response.status == HTTPStatus.FORBIDDEN:
                    metrics_operation.put_metric(err.__class__.__name__, 1)
                    metrics_operation.put_metric("Disallowed", 1)
                    metrics_operation.set_property(
                        MetricConstants.STATUS_CODE, response.status
                    )
                    logger.warning(
                        "Failed to set OC flag on post with info %s; may be a problem with the validator",
                        metrics_operation.metric_properties,
                    )
                    return {"type": "error", "code": "disallowed"}
            return await _handle_default_praw_exception(metrics_operation, err)
        except Exception as err:
            return _handle_default_non_praw_exception(metrics_operation, err)
        else:
            metrics_operation.put_metric(MetricConstants.SUCCESS, 1)
    return {"type": "success"}


class _LoadSubmissionSuccess(_Success):
    submission: ReadOnly[praw_models.Submission]


_LoadSubmissionResult = _LoadSubmissionSuccess | _Failure | _TransientFailure


async def load_submission(
    client: Reddit,
    entity_id: str,
    account_name: str,
    post_id: str,
    reddit_submission_id: str,
) -> _LoadSubmissionResult:
    async with get_reddit_operation_metrics(
        operation_name="LoadSubmission",
        method_name="Reddit.submission",
        properties={
            MetricConstants.ENTITY_ID: entity_id,
            MetricConstants.SERVICE_ACCOUNT_NAME: account_name,
            MetricConstants.POST_ID: post_id,
        },
    ) as metrics_operation:
        try:
            submission = await client.submission(id=reddit_submission_id)
        except (
            praw_exceptions.AsyncPRAWException,
            prawcore_exceptions.AsyncPrawcoreException,
        ) as err:
            return await _handle_default_praw_exception(metrics_operation, err)
        except Exception as err:
            return _handle_default_non_praw_exception(metrics_operation, err)
        else:
            metrics_operation.put_metric(MetricConstants.SUCCESS, 1)

    return {"type": "success", "submission": cast(praw_models.Submission, submission)}


class _LoadRedditorSuspended(TypedDict):
    type: ReadOnly[Literal["error"]]
    code: ReadOnly[Literal["suspended"]]


_LoadRedditorResult = _Success | _Failure | _TransientFailure | _LoadRedditorSuspended


async def load_redditor(
    client: Reddit,
    entity_id: str,
    account_name: str,
) -> _LoadRedditorResult:
    async with get_reddit_operation_metrics(
        operation_name="LoadRedditor",
        method_name="Reddit.redditor",
        properties={
            MetricConstants.ENTITY_ID: entity_id,
            MetricConstants.SERVICE_ACCOUNT_NAME: account_name,
        },
    ) as metrics_operation:
        try:
            user = await client.redditor(account_name)
            await user.load()
        except (
            praw_exceptions.AsyncPRAWException,
            prawcore_exceptions.AsyncPrawcoreException,
        ) as err:
            if isinstance(err, prawcore_exceptions.NotFound):
                response: aiohttp.ClientResponse = err.response
                metrics_operation.put_metric(err.__class__.__name__, 1)
                metrics_operation.put_metric("Suspended", 1)
                metrics_operation.set_property(
                    MetricConstants.STATUS_CODE, response.status
                )
                logger.warning(
                    "Failed to load Reddit account information for %s; user is probably suspended",
                    account_name,
                )
                return {"type": "error", "code": "suspended"}
            return await _handle_default_praw_exception(metrics_operation, err)
        except Exception as err:
            return _handle_default_non_praw_exception(metrics_operation, err)
        else:
            metrics_operation.put_metric(MetricConstants.SUCCESS, 1)

    return {"type": "success"}


_PostCommentResult = _Success | _Failure | _TransientFailure


async def post_comment_on_submission(
    submission: praw_models.Submission,
    body: str,
    *,
    entity_id: str,
    account_name: str,
    post_id: str,
) -> _PostCommentResult:
    async with get_reddit_operation_metrics(
        operation_name="PostComment",
        method_name="Submission.reply",
        properties={
            MetricConstants.ENTITY_ID: entity_id,
            MetricConstants.SERVICE_ACCOUNT_NAME: account_name,
            MetricConstants.POST_ID: post_id,
            MetricConstants.REDDIT_CONTENT_ID: submission.id,
        },
    ) as metrics_operation:
        try:
            await submission.reply(body)
        except (
            praw_exceptions.AsyncPRAWException,
            prawcore_exceptions.AsyncPrawcoreException,
        ) as err:
            return await _handle_default_praw_exception(metrics_operation, err)
        except Exception as err:
            return _handle_default_non_praw_exception(metrics_operation, err)
        else:
            metrics_operation.put_metric(MetricConstants.SUCCESS, 1)

    return {"type": "success"}


_DeleteSubmissionResult = _Success | _Failure | _TransientFailure


async def delete_submission(
    submission: praw_models.Submission,
    entity_id: str,
    account_name: str,
    post_id: str,
) -> _DeleteSubmissionResult:
    async with get_reddit_operation_metrics(
        operation_name="DeleteSubmission",
        method_name="Submission.delete",
        properties={
            MetricConstants.ENTITY_ID: entity_id,
            MetricConstants.SERVICE_ACCOUNT_NAME: account_name,
            MetricConstants.POST_ID: post_id,
            MetricConstants.REDDIT_CONTENT_ID: submission.id,
        },
    ) as metrics_operation:
        try:
            await submission.delete()
        except (
            praw_exceptions.AsyncPRAWException,
            prawcore_exceptions.AsyncPrawcoreException,
        ) as err:
            return await _handle_default_praw_exception(metrics_operation, err)
        except Exception as err:
            return _handle_default_non_praw_exception(metrics_operation, err)
        else:
            metrics_operation.put_metric(MetricConstants.SUCCESS, 1)

    return {"type": "success"}


async def _handle_default_praw_exception(
    metrics_operation: MetricsOperation,
    exception: (
        praw_exceptions.AsyncPRAWException | prawcore_exceptions.AsyncPrawcoreException
    ),
) -> _Failure | _TransientFailure:
    metrics_operation.put_metric(exception.__class__.__name__, 1)
    logger.exception(_build_error_string(metrics_operation, exception))
    if isinstance(exception, prawcore_exceptions.ResponseException):
        response: aiohttp.ClientResponse = exception.response
        metrics_operation.set_property(MetricConstants.STATUS_CODE, response.status)
        logger.error(
            "Exception %s is an instance of prawcore.ResponseException; Status code: %s, response body: %s",
            exception.__class__.__name__,
            response.status,
            await response.text(),
        )
        if response.status < HTTPStatus.INTERNAL_SERVER_ERROR:
            metrics_operation.put_metric(MetricConstants.FAILURE, 1)
            return {"type": "error", "code": "failure", "exception": exception}
        else:
            metrics_operation.put_metric(MetricConstants.TRANSIENT_FAILURE, 1)
            return {"type": "error", "code": "transient_failure"}
    else:
        metrics_operation.put_metric(MetricConstants.FAILURE, 1)
        return {"type": "error", "code": "failure", "exception": exception}


def _handle_default_non_praw_exception(
    metrics_operation: MetricsOperation, exception: Exception
) -> _Failure:
    metrics_operation.put_metric("NonPrawException", 1)
    metrics_operation.put_metric(MetricConstants.FAILURE, 1)
    logger.exception(_build_error_string(metrics_operation, exception))
    logger.error(
        "Exception %s is a non-PRAW exception, investigate further",
        exception.__class__.__name__,
    )
    return {"type": "error", "code": "failure", "exception": exception}


def _build_error_string(
    metrics_operation: MetricsOperation,
    exception: Exception,
):
    return f"Encountered a(n) {exception.__class__.__name__} during the Reddit {metrics_operation.operation_name} operation (method: {metrics_operation.method_name}); properties: {metrics_operation.metric_properties}"


async def is_account_suspended(
    initialized_service_client: Reddit, account_to_lookup: str
):
    response = await load_redditor(
        initialized_service_client, "PostDaddy", account_to_lookup
    )

    if response["type"] == "error" and response["code"] == "suspended":
        return True

    if response["type"] == "error":
        logger.error("Failed to check if an account is suspended but continuing anyway")

    return False
