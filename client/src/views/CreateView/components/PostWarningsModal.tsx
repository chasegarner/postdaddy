import {
  Button,
  ListItem,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Stack,
  Text,
  UnorderedList,
} from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "../../../hooks/desktop";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import {
  ContentPreviouslyScheduledToSubredditWarning,
  ContentUsedWarning,
  NoRedgifsAccountLinkedToRedditAccountWarning,
  PostScheduledWithin24HoursInTheSameSubredditWarning,
  PostWarning,
  VideoTooLongForRedgifsWarning,
} from "../../../api/warnings";
import { HelpPaths } from "../../../routes";
import { FiEdit } from "react-icons/fi";

type OwnProps = {
  accountName: string;
  subredditName: string;
  submitAnyway: () => Promise<void>;
  warnings: PostWarning[];
};

type Props = ManagableDialogProps & OwnProps;

export function PostWarningsModal(props: Props) {
  const {
    accountName,
    subredditName,
    submitAnyway,
    warnings,
    isOpen,
    onClose,
    onCloseComplete,
  } = props;

  const isDesktop = useIsDesktop();

  const activeButtonRef = React.useRef(null);

  return (
    <Modal
      closeOnEsc
      closeOnOverlayClick
      initialFocusRef={activeButtonRef}
      isCentered={!isDesktop}
      isOpen={isOpen}
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      size="xl"
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect="none" pb={2}>
          <Text>Post Warning{warnings.length === 1 ? "" : "s"}</Text>
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack spacing="4">
            <Text>
              PostDaddy has analyzed your post and recommends reviewing the
              following issue{warnings.length === 1 ? "" : "s"} before
              scheduling it:
            </Text>
            <UnorderedList>
              <Stack spacing={4}>
                {warnings.map((warning) => {
                  const warningContent =
                    postWarningToFormatter[warning.type] !== undefined
                      ? postWarningToFormatter[warning.type](
                          accountName,
                          subredditName,
                          warning,
                        )
                      : warning.type;
                  return (
                    <ListItem key={warning.type}>
                      {typeof warningContent === "string" && (
                        <Text>
                          {postWarningToFormatter[warning.type] !== undefined
                            ? postWarningToFormatter[warning.type](
                                accountName,
                                subredditName,
                                warning,
                              )
                            : warning.type}
                        </Text>
                      )}
                      {typeof warningContent !== "string" && warningContent}
                    </ListItem>
                  );
                })}
              </Stack>
            </UnorderedList>
            <Text>
              You can edit the post to address{" "}
              {warnings.length === 1
                ? "this recommendation"
                : "these recommendations"}{" "}
              or submit the post as-is.
            </Text>
          </Stack>
        </ModalBody>
        <ModalFooter>
          <Stack
            flex={1}
            justify={isDesktop ? "right" : undefined}
            align="stretch"
            direction="column"
            spacing={2}
          >
            <Button
              colorScheme="yellow"
              onClick={async () => {
                onClose();
                await submitAnyway();
              }}
            >
              Submit anyway
            </Button>
            <Button
              ref={activeButtonRef}
              variant={"outline"}
              rightIcon={<FiEdit />}
              onClick={() => {
                onClose();
              }}
            >
              Edit post
            </Button>
          </Stack>
        </ModalFooter>
      </ModalContent>
    </Modal>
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
          The file "
          {
            <Text as="span" fontWeight={"medium"}>
              {warning.filename}
            </Text>
          }
          "
        </>
      )}{" "}
      has already been scheduled to{" "}
      <Text as="span" fontWeight={"medium"}>
        r/{subredditName}
      </Text>
      . Most subreddits disallow posting duplicate content. Submitting this post
      could result in an account ban for{" "}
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
      The file "
      <Text as="span" fontWeight={"medium"}>
        {warning.filename}
      </Text>
      " exceeds the maximum video length for RedGIFs. RedGIFs.com will truncate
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
      The file "
      <Text as="span" fontWeight={"medium"}>
        {warning.filename}
      </Text>
      " will be uploaded to RedGIFs.com. However, no RedGIFs account is
      currently linked with the Reddit account{" "}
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
      within the same 24 hour period. Posting too frequently may trigger
      automated post removal filters or get your account banned on this
      subreddit. Select another date and time to post.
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
};

const postWarningToHelpPage: Partial<Record<PostWarning["type"], HelpPaths>> =
  {};
