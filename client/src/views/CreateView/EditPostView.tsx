import { useToast } from "@chakra-ui/react";
import React from "react";
import { useParams } from "react-router-dom";
import { getPost } from "../../api/post";
import {
  useContextDispatch,
  useDatePreferences,
  reloadRedditPostContext,
  useApplicationContext,
} from "../../context/UserInfoContext";
import { PostRow } from "../../model/posts";
import { editPost, splitDate } from "./shared";
import { StandalonePostForm } from "./StandalonePostForm";
import {
  NotificationType,
  showNotification,
  showTypedErrorNotification,
} from "../../context/NotificationContext";
import { setPageTitle } from "../../utilities/title";
import { sleep } from "../../utilities/async";
import { NonUniquePostLinkModal } from "./components/NonUniquePostLinkModal";
import { useActionModal } from "../../components/ActionDialog";
import { PostWarningsModal } from "./components/PostWarningsModal";
import { PostLoadError } from "./components/PostLoadError";
import { PostLoadingSpinner } from "./components/PostLoadingSpinner";

export function EditPostView() {
  const params = useParams<{ postId: string }>();
  const [error, setError] = React.useState<number | undefined>(undefined);
  const [existingPost, setExistingPost] = React.useState<PostRow | undefined>(
    undefined,
  );

  const { timezone } = useDatePreferences();
  const applicationContext = useApplicationContext();
  const contextDispatch = useContextDispatch();

  const { pushModal } = useActionModal();

  const toast = useToast();

  React.useEffect(() => {
    setPageTitle("Edit Post");
  }, []);

  React.useEffect(() => {
    loadPost(params["postId"]!);
  }, [params]);

  async function loadPost(postId: string) {
    const [success, response, code] = await getPost(postId);
    if (success) {
      setExistingPost(response.post);
    } else {
      setError(code);
    }
  }

  if (error !== undefined && (error === 400 || error === 404)) {
    return (
      <PostLoadError
        title="404'd."
        message="The post you've requested does not exist."
      />
    );
  }

  if (!existingPost) {
    return <PostLoadingSpinner />;
  }

  if (existingPost.lifecycle === "completed") {
    return (
      <PostLoadError
        title="Oops."
        message="This post has already been submitted to Reddit."
      />
    );
  }

  const { day, hours, minutes } = splitDate(
    existingPost.date_scheduled,
    timezone,
  );

  const selectedDeletionOptions = existingPost.deletion_options;
  const postDeletionEnabled = selectedDeletionOptions !== null;
  const postDeletionKarmaThresholdEnabled =
    postDeletionEnabled && selectedDeletionOptions.karma_threshold !== null;
  const autodeletionIntervalInHours =
    selectedDeletionOptions?.interval_in_hours ?? 24;
  const autodeletionKarmaThreshold =
    postDeletionKarmaThresholdEnabled &&
    selectedDeletionOptions.karma_threshold !== null
      ? selectedDeletionOptions.karma_threshold
      : 10;

  const hasComment = existingPost.content.comments.length > 0;
  const commentBody = existingPost.content.comments[0]?.body ?? "";

  async function reloadPostContext() {
    // It takes post stats longer to become accurate since it's computed via DynamoDB stream listeners
    await sleep(3_000);
    reloadRedditPostContext(contextDispatch);
  }

  return (
    <StandalonePostForm
      actionType="edit"
      startTouched="all"
      initialValues={{
        type: existingPost.content.body.type,
        title: existingPost.content.title,
        link:
          existingPost.content.body.type === "link"
            ? existingPost.content.body.link
            : "",
        fileId:
          existingPost.content.body.type === "media"
            ? existingPost.content.body.info.file_id
            : "",
        stagedSubreddit: existingPost.content.subreddit,
        subreddit: existingPost.content.subreddit,
        nsfw: existingPost.content.nsfw,
        spoilers: existingPost.content.spoilers,
        originalContent: existingPost.content.original_content,
        repliesToInbox: existingPost.content.send_replies_to_inbox,
        account: existingPost.account,
        day,
        hour: hours,
        minute: minutes,
        text:
          existingPost.content.body.type === "text"
            ? existingPost.content.body.text
            : "",
        postDeletionEnabled,
        postDeletionKarmaThresholdEnabled,
        autodeletionIntervalInHours,
        autodeletionKarmaThreshold,
        addComment: hasComment,
        comment: commentBody,
        flairId: existingPost.content.flair ?? undefined,
        existingPostId: existingPost.id,
      }}
      onSubmit={async ({
        state,
        dynamicState,
        validationRules,
        bypassWarnings,
        retry,
      }) => {
        if (params["postId"] === undefined) {
          return false;
        }
        const [success, response] = await editPost(
          state,
          validationRules,
          params["postId"],
          timezone,
          bypassWarnings,
        );
        if (success) {
          await sleep(2_000);
          reloadPostContext();
          showNotification(
            {
              title: "Post Updated",
              description: "The post was edited successfully.",
              type: NotificationType.Success,
              hasClose: true,
            },
            toast,
          );
          return true;
        }
        if (
          typeof response === "string" ||
          Array.isArray(response) ||
          !("type" in response)
        ) {
          showTypedErrorNotification(
            toast,
            applicationContext,
            "Update Failed",
            response,
            {
              autoclose: false,
              reference: {
                id: "post-server-validation-failed",
                mode: "update",
              },
            },
          );
        } else if (response.type === "warnings") {
          if (
            response.warnings.length === 1 &&
            response.warnings[0]?.type === "global-content-previously-used"
          ) {
            pushModal(NonUniquePostLinkModal, {
              submitAnyway: async () => await retry(true),
              subreddit: state.subreddit,
              warning: response.warnings[0],
            });
          } else {
            pushModal(PostWarningsModal, {
              accountName: state.account,
              subredditName: dynamicState.subredditDisplayName,
              submitAnyway: async () => await retry(true),
              warnings: response.warnings,
            });
          }
        } else {
          showTypedErrorNotification(
            toast,
            applicationContext,
            "Update Failed",
            response,
            {
              autoclose: false,
              reference: {
                id: "post-server-validation-failed",
                mode: "update",
              },
            },
          );
        }
        return false;
      }}
      showCancelButton
      showPostType
      showSecondaryPostingOptions={false}
      title="Edit Post"
    />
  );
}
