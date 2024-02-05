import { useToast } from "@chakra-ui/react";
import React from "react";
import { useSearchParams } from "react-router-dom";
import {
  reloadRedditPostContext,
  useApplicationContext,
  useContextDispatch,
} from "../../context/UserInfoContext";
import { nowWithTimezoneOffset } from "../../utilities/date";
import { createPost, getInitialDate } from "./shared";
import { StandalonePostForm } from "./StandalonePostForm";
import {
  NotificationType,
  showNotification,
  showTypedErrorNotification,
} from "../../context/NotificationContext";
import { setPageTitle } from "../../utilities/title";
import { sleep } from "../../utilities/async";
import { useActionModal } from "../../components/ActionDialog";
import { OutOfPostsModal } from "./components/OutOfPostsModal";
import { TypedApiErrorOrWarningType, getPost } from "../../api/post";
import { NonUniquePostLinkModal } from "./components/NonUniquePostLinkModal";
import { PostWarningsModal } from "./components/PostWarningsModal";
import { CreateStandalonePostState } from "../../model/standalone";
import { PostRow } from "../../model/posts";
import { PostLoadError } from "./components/PostLoadError";
import { PostLoadingSpinner } from "./components/PostLoadingSpinner";

export function CreatePostView() {
  const appContext = useApplicationContext();
  const timezone = appContext.user.settings.timezone ?? undefined;
  const [searchParams, setSearchParams] = useSearchParams();
  const contextDispatch = useContextDispatch();

  const [initialState, setInitialState] = React.useState<
    CreateStandalonePostState | undefined
  >();
  const [postNotFound, setPostNotFound] = React.useState(false);

  const { pushModal } = useActionModal();

  const toast = useToast();

  React.useEffect(() => {
    setPageTitle("Create Post");
    const existingPostId = searchParams.get("copy");
    if (existingPostId !== null) {
      loadInitialValuesFromExistingPost(existingPostId);
    } else {
      setInitialState(
        buildInitialStateFromSearchParams(searchParams, timezone),
      );
    }
  }, []);

  async function loadInitialValuesFromExistingPost(postId: string) {
    const [success, response] = await getPost(postId);
    if (success) {
      const post = response.post;
      setInitialState(buildInitialStateFromExistingPost(post, timezone));
      searchParams.delete("copy");
      setSearchParams(searchParams, {
        replace: true,
      });
    } else {
      setPostNotFound(true);
    }
  }

  if (postNotFound) {
    return (
      <PostLoadError
        title="404'd."
        message="The post you've attempted to copy does not exist."
      />
    );
  }

  if (initialState === undefined) {
    return <PostLoadingSpinner />;
  }

  async function reloadPostContext() {
    // It takes post stats longer to become accurate since it's computed via DynamoDB stream listeners
    await sleep(3_000);
    reloadRedditPostContext(contextDispatch);
  }

  return (
    <StandalonePostForm
      actionType="create"
      startTouched="non-default"
      initialValues={initialState}
      resetInitialValues={setInitialState}
      onSubmit={async ({
        state,
        dynamicState,
        validationRules,
        bypassWarnings,
        retry,
      }) => {
        const [success, response] = await createPost(
          state,
          validationRules,
          timezone,
          bypassWarnings,
        );
        if (success) {
          // The use of sleep(...) here and below is to allow Dynamo GSIs time to become fully consistent.
          // I hate it, but it's the best solution outside of additional time and complexity.
          await sleep(2_000);
          reloadPostContext();
          showNotification(
            {
              title: "Post Scheduled",
              description: "The post was scheduled successfully.",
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
            appContext,
            "Post Failed",
            response,
            {
              autoclose: false,
              reference: {
                id: "post-server-validation-failed",
                mode: "update",
              },
            },
          );
        } else if (response.type == "post-limit-exceeded") {
          pushModal(OutOfPostsModal, {
            dateRange: response.error.date_range,
            limit: response.error.limit,
          });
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
            appContext,
            "Post Failed",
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
      showCancelButton={false}
      showPostType
      showSecondaryPostingOptions
      title="Create Post"
    />
  );
}

export function getTypedPostResponse(error: TypedApiErrorOrWarningType) {
  if (typeof error === "string" || Array.isArray(error) || !("type" in error)) {
    return undefined;
  }
  return error;
}

function buildInitialStateFromSearchParams(
  searchParams: URLSearchParams,
  timezone: string | undefined,
): CreateStandalonePostState {
  const initialHour = getInitialHour(searchParams.get("hour"));
  const initialMinutes = getInitialMinutes(searchParams.get("minutes"));

  const initialDate =
    getNextDayOfWeek(
      searchParams.get("dayOfWeek"),
      timezone,
      initialHour,
      initialMinutes,
    ) ?? getInitialDate(searchParams.get("initialDate"), timezone);

  const initialSubreddit = searchParams.get("subreddit") ?? "";

  const contentParam = searchParams.get("content");
  const fileId = contentParam ?? "";

  return {
    type: fileId === "" ? "link" : "media",
    title: "",
    link: "",
    fileId,
    stagedSubreddit: initialSubreddit,
    subreddit: initialSubreddit,
    nsfw: false,
    spoilers: false,
    originalContent: false,
    repliesToInbox: false,
    account: "",
    day: initialDate,
    hour: initialHour,
    minute: initialMinutes,
    text: "",
    postDeletionEnabled: false,
    postDeletionKarmaThresholdEnabled: false,
    autodeletionIntervalInHours: 24,
    autodeletionKarmaThreshold: 10,
    addComment: false,
    comment: "",
    flairId: undefined,
  };
}

function getNextDayOfWeek(
  dayOfWeekParam: string | null,
  timezone: string | undefined,
  initialHour: number | undefined,
  initialMinutes: number | undefined,
) {
  if (dayOfWeekParam === null) {
    return undefined;
  }

  const targetDayOfWeek = Number(dayOfWeekParam);

  if (
    Number.isNaN(targetDayOfWeek) ||
    targetDayOfWeek < 0 ||
    targetDayOfWeek > 6
  ) {
    return undefined;
  }

  const today = nowWithTimezoneOffset(timezone);

  const targetDayOfWeekWithIsoOffset = targetDayOfWeek + 1;

  if (today.weekday === targetDayOfWeekWithIsoOffset) {
    const hourIsInPast = initialHour !== undefined && today.hour > initialHour;
    const minuteInTheHourIsInPast =
      initialHour !== undefined &&
      initialMinutes !== undefined &&
      today.hour === initialHour &&
      today.minute >= initialMinutes;
    if (hourIsInPast || minuteInTheHourIsInPast) {
      const initialDate = today.plus({ days: 7 });
      return initialDate
        .set({ hour: 0, minute: 0, second: 0, millisecond: 0 })
        .toJSDate();
    }
  }

  const newDate = today.plus({
    days: (targetDayOfWeekWithIsoOffset - today.weekday + 7) % 7,
  });
  return newDate
    .set({ hour: 0, minute: 0, second: 0, millisecond: 0 })
    .toJSDate();
}

function getInitialHour(hourParam: string | null) {
  if (hourParam === null) {
    return undefined;
  }

  const hourValue = Number(hourParam);

  if (!Number.isNaN(hourValue) && hourValue >= 0 && hourValue <= 23) {
    return hourValue;
  }

  return undefined;
}

function getInitialMinutes(minutesParam: string | null) {
  if (minutesParam == null) {
    return undefined;
  }

  const minutes = Number(minutesParam);

  if (
    !Number.isNaN(minutes) &&
    minutes >= 0 &&
    minutes <= 60 &&
    minutes % 5 == 0
  ) {
    return minutes;
  }

  return undefined;
}

function buildInitialStateFromExistingPost(
  post: PostRow,
  timezone: string | undefined,
): CreateStandalonePostState {
  const initialDate = getInitialDate(null, timezone);

  const selectedDeletionOptions = post.deletion_options;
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

  const hasComment = post.content.comments.length > 0;
  const commentBody = post.content.comments[0]?.body ?? "";

  return {
    type: post.content.body.type,
    title: post.content.title,
    link: post.content.body.type === "link" ? post.content.body.link : "",
    fileId:
      post.content.body.type === "media" ? post.content.body.info.file_id : "",
    stagedSubreddit: "",
    subreddit: "",
    nsfw: post.content.nsfw,
    spoilers: post.content.spoilers,
    originalContent: post.content.original_content,
    repliesToInbox: post.content.send_replies_to_inbox,
    account: post.account,
    day: initialDate,
    hour: undefined,
    minute: undefined,
    text: post.content.body.type === "text" ? post.content.body.text : "",
    postDeletionEnabled,
    postDeletionKarmaThresholdEnabled,
    autodeletionIntervalInHours,
    autodeletionKarmaThreshold,
    addComment: hasComment,
    comment: commentBody,
    flairId: post.content.flair ?? undefined,
  };
}
