import { FailedPostRow } from "../model/posts";
import { sprintf } from "sprintf-js";
import { HelpPaths } from "../routes";

const knownErrorCodes = [
  "PD_APPLICATION_ERROR",
  "PD_IMGVAULT_UPLOAD_FAILURE",
  "PD_MEDIA_MISSING",
  "PD_MORE_THAN_ONE_POST_IN_TIMESLOT",
  "PD_POST_LIMIT_EXCEEDED",
  "PD_REDDIT_ACCOUNT_REMOVED",
  "PD_REDDIT_ACCOUNT_SUSPENDED",
  "PD_REDDIT_AUTH_REVOKED",
  "PD_REDDIT_SUBREDDIT_LOAD_FAILED",
  "PD_REDDIT_SUBREDDIT_NOEXIST",
  "PD_REDDIT_SUBREDDIT_USER_NOT_AUTHORIZED",
  "PD_REDGIFS_NOT_LINKED",
  "PD_REDGIFS_UPLOAD_FAILURE",
  "PD_SOCIAL_ACCOUNT_LIMIT_EXCEEDED",
  "REDDIT_ALREADY_SUB",
  "REDDIT_BAD_URL",
  "REDDIT_BAD_SR_NAME",
  "REDDIT_BANNED_FROM_SUBREDDIT",
  "REDDIT_BANNED_IP",
  "REDDIT_DOMAIN_BANNED",
  "REDDIT_IMAGES_NOTALLOWED",
  "REDDIT_INVALID_CROSSPOST_THING",
  "REDDIT_INVALID_OPTION",
  "REDDIT_IN_TIMEOUT",
  "REDDIT_MEDIA_UPLOADS_NOTALLOWED",
  "REDDIT_MUTED_FROM_SUBREDDIT",
  "REDDIT_NO_IMAGES",
  "REDDIT_NO_LINKS",
  "REDDIT_NO_SELFS",
  "REDDIT_NO_TEXT",
  "REDDIT_NO_URL",
  "REDDIT_NO_VIDEOS",
  "REDDIT_ONLY_IMAGES_ALLOWED",
  "REDDIT_ONLY_VIDEOS_ALLOWED",
  "REDDIT_OVER18_SUBREDDIT_CROSSPOST",
  "REDDIT_QUARANTINE_REQUIRES_VERIFICATION",
  "REDDIT_SUBMIT_VALIDATION_BODY_BLACKLISTED_STRING",
  "REDDIT_SUBMIT_VALIDATION_BODY_NOT_ALLOWED",
  "REDDIT_SUBMIT_VALIDATION_BODY_REGEX_REQUIREMENT",
  "REDDIT_SUBMIT_VALIDATION_BODY_REQUIRED",
  "REDDIT_SUBMIT_VALIDATION_BODY_REQUIREMENT",
  "REDDIT_SUBMIT_VALIDATION_FLAIR_REQUIRED",
  "REDDIT_SUBMIT_VALIDATION_MAX_LENGTH",
  "REDDIT_SUBMIT_VALIDATION_MIN_LENGTH",
  "REDDIT_SUBMIT_VALIDATION_LINK_BLACKLIST",
  "REDDIT_SUBMIT_VALIDATION_LINK_WHITELIST",
  "REDDIT_SUBMIT_VALIDATION_REPOST",
  "REDDIT_SUBMIT_VALIDATION_TITLE_BLACKLISTED_STRING",
  "REDDIT_SUBMIT_VALIDATION_TITLE_REGEX_REQUIREMENT",
  "REDDIT_SUBMIT_VALIDATION_TITLE_REQUIREMENT",
  "REDDIT_SUBREDDIT_NO_ACCESS",
  "REDDIT_SUBREDDIT_NOEXIST",
  "REDDIT_SUBREDDIT_NOTALLOWED",
  "REDDIT_SUBREDDIT_NOTALLOWED_BANNED",
  "REDDIT_SUBREDDIT_OUTBOUND_MENTIONS_DISALLOWED",
  "REDDIT_SUBREDDIT_REQUIRED",
  "REDDIT_TOO_LONG",
  "REDDIT_TOO_SHORT",
  "REDDIT_USERNAME_OUTBOUND_MENTIONS_DISALLOWED",
  "REDDIT_VERIFIED_USER_REQUIRED",
] as const;

type ErrorCode = (typeof knownErrorCodes)[number];

const errorStringsEnUs: Record<ErrorCode, string> = {
  PD_APPLICATION_ERROR:
    "PostDaddy failed to submit the post; support has been notified; please reschedule the post",
  PD_IMGVAULT_UPLOAD_FAILURE: "Failed to upload media to imgvau.lt",
  PD_MEDIA_MISSING:
    "Media was removed from PostDaddy before the post was submitted",
  PD_MORE_THAN_ONE_POST_IN_TIMESLOT:
    "Post was canceled because another post was submitted in the same timeslot with the account u/%s; this protects your Reddit account from potential shadowbans and suspensions",
  PD_POST_LIMIT_EXCEEDED:
    "Post was not submitted because it exceeds your PostDaddy account's posting limits",
  PD_REDDIT_ACCOUNT_REMOVED:
    "Could not post as u/%s because the account was removed from PostDaddy",
  PD_REDDIT_ACCOUNT_SUSPENDED:
    "Account u/%s has been suspended on Reddit; appeal the suspension, and wait until it is lifted before rescheduling the post",
  PD_REDDIT_AUTH_REVOKED:
    "Could not connect to Reddit as user %s; please reconnect this account",
  PD_REDDIT_SUBREDDIT_LOAD_FAILED: "Failed to load details for subreddit r/%s",
  PD_REDDIT_SUBREDDIT_NOEXIST:
    "Subreddit r/%s does not exist or has been banned from Reddit",
  PD_REDDIT_SUBREDDIT_USER_NOT_AUTHORIZED:
    "Reddit account %s does not have permission to post to r/%s",
  PD_REDGIFS_NOT_LINKED:
    "Reddit account %s could not post adult NSFW content; please associate a RedGIFs account with this account",
  PD_REDGIFS_UPLOAD_FAILURE: "Failed to upload media to RedGIFs",
  PD_SOCIAL_ACCOUNT_LIMIT_EXCEEDED:
    "Post was not submitted because you have too many social accounts connected for your current subscription tier; remove the extra social accounts to continue posting",
  REDDIT_ALREADY_SUB:
    "The content you've tried to submit was previously submitted to r/%s",
  REDDIT_BAD_SR_NAME: "Subreddit r/%s is not a valid subreddit",
  REDDIT_BAD_URL: "The link that you've attempted to post is invalid",
  REDDIT_BANNED_FROM_SUBREDDIT: "User %s is banned from r/%s",
  REDDIT_BANNED_IP:
    "PostDaddy failed to post this content to Reddit; application error",
  REDDIT_DOMAIN_BANNED: "Posts from this domain have been banned from Reddit",
  REDDIT_IMAGES_NOTALLOWED: "Images are not allowed in subreddit r/%s",
  REDDIT_INVALID_CROSSPOST_THING: "Crosspost is invalid",
  REDDIT_INVALID_OPTION: "An invalid option was specified in the post",
  REDDIT_IN_TIMEOUT: "Account %s has been suspended from Reddit",
  REDDIT_MEDIA_UPLOADS_NOTALLOWED:
    "Subreddit r/%s does not allow media uploads",
  REDDIT_MUTED_FROM_SUBREDDIT: "Account %s has been muted from r/%s",
  REDDIT_NO_IMAGES: "Subreddit r/%s does not allow image posts",
  REDDIT_NO_LINKS: "Subreddit r/%s does not allow link posts",
  REDDIT_NO_SELFS: "Subreddit r/%s does not allow text posts",
  REDDIT_NO_TEXT: "Missing text in a required field",
  REDDIT_NO_URL: "Link posts require a URL",
  REDDIT_NO_VIDEOS: "Subreddit r/%s does not allow video posts",
  REDDIT_OVER18_SUBREDDIT_CROSSPOST: "Cannot crosspost NSFW content into r/%s",
  REDDIT_ONLY_IMAGES_ALLOWED: "Only images may be posted to r/%s",
  REDDIT_ONLY_VIDEOS_ALLOWED: "Only videos may be posted to r/%s",
  REDDIT_QUARANTINE_REQUIRES_VERIFICATION:
    "You must verify your email address on Reddit to post to r/%s",
  REDDIT_SUBMIT_VALIDATION_BODY_BLACKLISTED_STRING:
    "The post body contains a text that has been blacklisted in r/%s",
  REDDIT_SUBMIT_VALIDATION_BODY_NOT_ALLOWED:
    "Subreddit r/%s does not allow a text body in submissions",
  REDDIT_SUBMIT_VALIDATION_BODY_REGEX_REQUIREMENT:
    "Post does not meet a text body requirement set by r/%s",
  REDDIT_SUBMIT_VALIDATION_BODY_REQUIRED:
    "Subreddit r/%s requires body text in submissions",
  REDDIT_SUBMIT_VALIDATION_BODY_REQUIREMENT:
    "Post does not meet a text body requirement set by r/%s",
  REDDIT_SUBMIT_VALIDATION_FLAIR_REQUIRED: "Subreddit r/%s requires post flair",
  REDDIT_SUBMIT_VALIDATION_LINK_BLACKLIST:
    "Subreddit r/%s does has the link in a blacklist",
  REDDIT_SUBMIT_VALIDATION_LINK_WHITELIST:
    "Subreddit r/%s only allows whitelisted links",
  REDDIT_SUBMIT_VALIDATION_MAX_LENGTH:
    "The text content length exceedes the max allowed in r/%s",
  REDDIT_SUBMIT_VALIDATION_MIN_LENGTH:
    "The text content length does not meet the minimum required in r/%s",
  REDDIT_SUBMIT_VALIDATION_REPOST:
    "The content you've tried to submit was previously submitted to this r/%s",
  REDDIT_SUBMIT_VALIDATION_TITLE_BLACKLISTED_STRING:
    "One or more words in the post title are disallowed in r/%s",
  REDDIT_SUBMIT_VALIDATION_TITLE_REGEX_REQUIREMENT:
    "Title does not meet a requirement required by r/%s",
  REDDIT_SUBMIT_VALIDATION_TITLE_REQUIREMENT:
    "Missing one or more required words in the title for r/%s",
  REDDIT_SUBREDDIT_NO_ACCESS: "User %s does not have access to subreddit r/%s",
  REDDIT_SUBREDDIT_NOEXIST: "Subreddit r/%s does not exist",
  REDDIT_SUBREDDIT_NOTALLOWED:
    "User %s is not allowed to post to subreddit r/%s; it may be restricted or private",
  REDDIT_SUBREDDIT_NOTALLOWED_BANNED: "User %s is banned from r/%s",
  REDDIT_SUBREDDIT_OUTBOUND_MENTIONS_DISALLOWED:
    "Not allowed to link to other subreddits in r/%s",
  REDDIT_SUBREDDIT_REQUIRED: "Subreddit not specified in post",
  REDDIT_TOO_LONG: "Post title or body is too long to be submitted",
  REDDIT_TOO_SHORT: "Post title or body is too short to be submitted",
  REDDIT_USERNAME_OUTBOUND_MENTIONS_DISALLOWED:
    "Not allowed to mention Reddit users on r/%s",
  REDDIT_VERIFIED_USER_REQUIRED:
    "You must verify your email address on Reddit to post to r/%s",
};

function noFormat(_post: FailedPostRow, errorCode: ErrorCode) {
  return errorStringsEnUs[errorCode];
}

function formatAccount(post: FailedPostRow, errorCode: ErrorCode) {
  return sprintf(errorStringsEnUs[errorCode], post.account);
}

function formatSubreddit(post: FailedPostRow, errorCode: ErrorCode) {
  return sprintf(errorStringsEnUs[errorCode], post.content.subreddit);
}

function formatUserSubreddit(post: FailedPostRow, errorCode: ErrorCode) {
  return sprintf(
    errorStringsEnUs[errorCode],
    post.account,
    post.content.subreddit,
  );
}

const stringToFormatFunction: Record<
  ErrorCode,
  (post: FailedPostRow, errorCode: ErrorCode) => string
> = {
  PD_APPLICATION_ERROR: noFormat,
  PD_IMGVAULT_UPLOAD_FAILURE: noFormat,
  PD_MEDIA_MISSING: noFormat,
  PD_MORE_THAN_ONE_POST_IN_TIMESLOT: formatAccount,
  PD_POST_LIMIT_EXCEEDED: noFormat,
  PD_REDDIT_ACCOUNT_REMOVED: formatAccount,
  PD_REDDIT_ACCOUNT_SUSPENDED: formatAccount,
  PD_REDDIT_AUTH_REVOKED: formatAccount,
  PD_REDDIT_SUBREDDIT_LOAD_FAILED: formatSubreddit,
  PD_REDDIT_SUBREDDIT_NOEXIST: formatSubreddit,
  PD_REDDIT_SUBREDDIT_USER_NOT_AUTHORIZED: formatUserSubreddit,
  PD_REDGIFS_NOT_LINKED: formatAccount,
  PD_REDGIFS_UPLOAD_FAILURE: noFormat,
  PD_SOCIAL_ACCOUNT_LIMIT_EXCEEDED: noFormat,
  REDDIT_ALREADY_SUB: formatSubreddit,
  REDDIT_BAD_SR_NAME: formatSubreddit,
  REDDIT_BAD_URL: noFormat,
  REDDIT_BANNED_FROM_SUBREDDIT: formatUserSubreddit,
  REDDIT_BANNED_IP: noFormat,
  REDDIT_DOMAIN_BANNED: noFormat,
  REDDIT_IMAGES_NOTALLOWED: formatSubreddit,
  REDDIT_IN_TIMEOUT: formatAccount,
  REDDIT_INVALID_CROSSPOST_THING: noFormat,
  REDDIT_INVALID_OPTION: noFormat,
  REDDIT_MEDIA_UPLOADS_NOTALLOWED: formatSubreddit,
  REDDIT_MUTED_FROM_SUBREDDIT: formatUserSubreddit,
  REDDIT_NO_IMAGES: formatSubreddit,
  REDDIT_NO_LINKS: formatSubreddit,
  REDDIT_NO_SELFS: formatSubreddit,
  REDDIT_NO_TEXT: noFormat,
  REDDIT_NO_URL: noFormat,
  REDDIT_NO_VIDEOS: formatSubreddit,
  REDDIT_ONLY_IMAGES_ALLOWED: formatSubreddit,
  REDDIT_ONLY_VIDEOS_ALLOWED: formatSubreddit,
  REDDIT_OVER18_SUBREDDIT_CROSSPOST: formatSubreddit,
  REDDIT_QUARANTINE_REQUIRES_VERIFICATION: formatSubreddit,
  REDDIT_SUBMIT_VALIDATION_BODY_BLACKLISTED_STRING: formatSubreddit,
  REDDIT_SUBMIT_VALIDATION_BODY_NOT_ALLOWED: formatSubreddit,
  REDDIT_SUBMIT_VALIDATION_BODY_REGEX_REQUIREMENT: formatSubreddit,
  REDDIT_SUBMIT_VALIDATION_BODY_REQUIRED: formatSubreddit,
  REDDIT_SUBMIT_VALIDATION_BODY_REQUIREMENT: formatSubreddit,
  REDDIT_SUBMIT_VALIDATION_FLAIR_REQUIRED: formatSubreddit,
  REDDIT_SUBMIT_VALIDATION_LINK_BLACKLIST: formatSubreddit,
  REDDIT_SUBMIT_VALIDATION_LINK_WHITELIST: formatSubreddit,
  REDDIT_SUBMIT_VALIDATION_MAX_LENGTH: formatSubreddit,
  REDDIT_SUBMIT_VALIDATION_MIN_LENGTH: formatSubreddit,
  REDDIT_SUBMIT_VALIDATION_REPOST: formatSubreddit,
  REDDIT_SUBMIT_VALIDATION_TITLE_BLACKLISTED_STRING: formatSubreddit,
  REDDIT_SUBMIT_VALIDATION_TITLE_REGEX_REQUIREMENT: formatSubreddit,
  REDDIT_SUBMIT_VALIDATION_TITLE_REQUIREMENT: formatSubreddit,
  REDDIT_SUBREDDIT_NO_ACCESS: formatUserSubreddit,
  REDDIT_SUBREDDIT_NOEXIST: formatSubreddit,
  REDDIT_SUBREDDIT_NOTALLOWED: formatUserSubreddit,
  REDDIT_SUBREDDIT_NOTALLOWED_BANNED: formatUserSubreddit,
  REDDIT_SUBREDDIT_OUTBOUND_MENTIONS_DISALLOWED: formatSubreddit,
  REDDIT_SUBREDDIT_REQUIRED: noFormat,
  REDDIT_TOO_LONG: noFormat,
  REDDIT_TOO_SHORT: noFormat,
  REDDIT_USERNAME_OUTBOUND_MENTIONS_DISALLOWED: formatSubreddit,
  REDDIT_VERIFIED_USER_REQUIRED: formatSubreddit,
};

const errorCodeToHelpPage: Partial<Record<ErrorCode, HelpPaths>> = {
  PD_REDDIT_ACCOUNT_SUSPENDED: HelpPaths.RedditAccountSuspended,
  REDDIT_BANNED_FROM_SUBREDDIT: HelpPaths.RedditBannedFromSubreddit,
  REDDIT_SUBREDDIT_NOTALLOWED: HelpPaths.RedditSubredditRestrictedOrPrivate,
  REDDIT_SUBREDDIT_NOTALLOWED_BANNED: HelpPaths.RedditBannedFromSubreddit,
  PD_APPLICATION_ERROR: HelpPaths.RedditApplicationError,
};

export function getFailedPostErrorData(
  post: FailedPostRow,
): [ErrorCode, string, string | undefined][] {
  const errorCodes = post.failure_codes as ErrorCode[];
  return errorCodes.map((code) => {
    return [
      code,
      stringToFormatFunction[code]
        ? stringToFormatFunction[code](post, code)
        : `Error code: ${code}; please contact support for assistance`,
      errorCodeToHelpPage[code],
    ];
  });
}
