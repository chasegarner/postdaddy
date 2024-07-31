import React from "react";
import {
  ContentPreviouslyScheduledToSubredditWarning,
  ContentUsedWarning,
  NoRedgifsAccountLinkedToRedditAccountWarning,
  PostScheduledWithin24HoursInTheSameSubredditWarning,
  PostWarning,
  VideoTooLongForRedgifsWarning,
  VideoTypeNotSupportedByImgvaultWarning,
} from "../../../api/warnings";
import { Alert, AlertIcon, Stack, Text } from "@chakra-ui/react";
import { FiAlertTriangle } from "react-icons/fi";
import { HelpPaths } from "../../../routes";

type Props = {
  accountName: string;
  subredditName: string;
  warnings: PostWarning[] | undefined;
};

export function PostWarningStack(props: Props) {
  const { accountName, subredditName, warnings } = props;

  if (warnings === undefined || warnings.length === 0) {
    return null;
  }

  return (
    <Stack fontSize={"sm"} spacing="2" pb="4">
      {warnings?.map((warning) => {
        const warningContent =
          postWarningToFormatter[warning.type] !== undefined
            ? postWarningToFormatter[warning.type](
                accountName,
                subredditName,
                warning,
              )
            : warning.type;
        return (
          <Alert key={warning.type} status="warning" variant="left-accent">
            <AlertIcon as={FiAlertTriangle} />
            {warningContent}
          </Alert>
        );
      })}
    </Stack>
  );
}

function makeContentUsedWarning(
  accountName: string,
  subredditName: string,
  warning: ContentUsedWarning,
) {
  return (
    <Text>
      You have previously scheduled{" "}
      {warning.post_count === 1
        ? "a post"
        : `${warning.post_count.toLocaleString()} posts`}{" "}
      that use{warning.post_count === 1 ? "s" : ""}{" "}
      {warning.filename === null ? (
        "this file"
      ) : (
        <>
          "
          <Text as="span" fontWeight={"medium"}>
            {warning.filename}
          </Text>
          "
        </>
      )}
      . In some cases, {warning.post_count === 1 ? "both posts" : "each post"}{" "}
      may use the same link to this media. This post may be automatically marked
      as spam if Reddit detects that the link has been posted previously.
      Upgrade to a subscription to enable Clean Links which ensures that a
      unique link is always submitted.
    </Text>
  );
}

function makeContentPreviouslyScheduledToSubredditWarning(
  accountName: string,
  subredditName: string,
  warning: ContentPreviouslyScheduledToSubredditWarning,
) {
  return (
    <Text>
      {warning.filename === null ? (
        "This file"
      ) : (
        <>
          The file{" "}
          {
            <Text as="span" fontWeight={"medium"}>
              {warning.filename}
            </Text>
          }
        </>
      )}{" "}
      has already been scheduled to{" "}
      <Text as="span" fontWeight={"medium"}>
        r/{subredditName}
      </Text>
      . Most subreddits disallow posting duplicate content. Submitting this post
      may result in an account ban for{" "}
      <Text as="span" fontWeight={"medium"}>
        u/{accountName}
      </Text>{" "}
      on this subreddit.
    </Text>
  );
}

function makeVideoTooLongForRedgifsWarning(
  accountName: string,
  subredditName: string,
  warning: VideoTooLongForRedgifsWarning,
) {
  return (
    <Text>
      The file{" "}
      <Text as="span" fontWeight={"medium"}>
        {warning.filename}
      </Text>{" "}
      exceeds the maximum video length for RedGIFs. RedGIFs.com will truncate
      the video to the first 60 seconds.
    </Text>
  );
}

function makeNoRedgifsAccountLinkedToRedditAccountWarning(
  accountName: string,
  subredditName: string,
  warning: NoRedgifsAccountLinkedToRedditAccountWarning,
) {
  return (
    <Text>
      The file{" "}
      <Text as="span" fontWeight={"medium"}>
        {warning.filename}
      </Text>{" "}
      will be uploaded to RedGIFs.com. However, no RedGIFs account is currently
      linked with the Reddit account{" "}
      <Text as="span" fontWeight={"medium"}>
        u/{accountName}
      </Text>
      . This post will fail if a RedGIFs account is not linked before the
      scheduled date. Connect a RedGIFs account and link it to this Reddit
      account in Account Settings.
    </Text>
  );
}

function makePostScheduledWithin24HoursInTheSameSubredditWarning(
  accountName: string,
  subredditName: string,
  warning: PostScheduledWithin24HoursInTheSameSubredditWarning,
) {
  return (
    <Text>
      Another post has been scheduled to{" "}
      <Text as="span" fontWeight={"medium"}>
        r/{subredditName}
      </Text>{" "}
      with{" "}
      <Text as="span" fontWeight={"medium"}>
        u/{accountName}
      </Text>{" "}
      within the same 24 hour period. Posting to the same subreddit too
      frequently may trigger automated post removal filters or result in an
      account ban on this subreddit.
    </Text>
  );
}

function makeVideoTypeNotSupportedByImgvaultWarning(
  accountName: string,
  subredditName: string,
  warning: VideoTypeNotSupportedByImgvaultWarning,
) {
  return (
    <Text>
      The file{" "}
      <Text as="span" fontWeight={"medium"}>
        {warning.filename}
      </Text>{" "}
      cannot be uploaded to imgvau.lt because the video is not an MP4 file.
      Support for additional formats will be added in the future, but for now,
      please reupload the file as an MP4 file to submit this video.
    </Text>
  );
}

const postWarningToFormatter: Record<
  PostWarning["type"],
  (accountName: string, subredditName: string, warning: any) => React.ReactNode
> = {
  "global-content-previously-used": makeContentUsedWarning,
  "content-previously-scheduled-to-same-subreddit":
    makeContentPreviouslyScheduledToSubredditWarning,
  "video-too-long-for-redgifs": makeVideoTooLongForRedgifsWarning,
  "no-redgifs-account-linked-to-reddit-account":
    makeNoRedgifsAccountLinkedToRedditAccountWarning,
  "post-scheduled-within-24-hours-in-the-same-subreddit":
    makePostScheduledWithin24HoursInTheSameSubredditWarning,
  "video-type-not-supported-by-imgvault":
    makeVideoTypeNotSupportedByImgvaultWarning,
};

const postWarningToHelpPage: Partial<Record<PostWarning["type"], HelpPaths>> =
  {};
