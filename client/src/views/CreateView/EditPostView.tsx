import {
  Button,
  Center,
  Heading,
  Icon,
  Spinner,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { FiAlertTriangle, FiArrowLeft } from "react-icons/fi";
import { Link, useParams } from "react-router-dom";
import { getPost } from "../../api/post";
import {
  useContextDispatch,
  useDatePreferences,
  reloadRedditPostContext,
  useApplicationContext,
} from "../../context/UserInfoContext";
import { PostRow } from "../../model/posts";
import { Paths } from "../../routes";
import { editPost } from "./shared";
import { StandalonePostForm } from "./StandalonePostForm";
import {
  NotificationType,
  generateNotification,
  showApiError,
  showTypedApiError,
} from "../../context/NotificationContext";
import { setPageTitle } from "../../utilities/title";
import { sleep } from "../../utilities/async";
import { NonUniquePostLinkModal } from "./components/NonUniquePostLinkModal";
import { useActionModal } from "../../components/ActionDialog";
import { PostWarningsModal } from "./components/PostWarningsModal";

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
      <Center height={{ base: "50vh", lg: "90vh" }}>
        <Stack
          alignItems="center"
          border="1px"
          borderColor="gray.300"
          borderRadius="md"
          padding={10}
        >
          <Icon as={FiAlertTriangle} boxSize="16" color="gray.600" />
          <Heading size="md">404&apos;d.</Heading>
          <Text pb={2} textAlign="center">
            The post you&apos;ve requested does not exist.
          </Text>
          <Button
            as={Link}
            colorScheme="gray"
            iconSpacing="1"
            leftIcon={<FiArrowLeft fontSize="1.25em" />}
            size="xs"
            to={Paths.ScheduledPosts}
            variant="outline"
          >
            Return to Posts
          </Button>
        </Stack>
      </Center>
    );
  }

  if (!existingPost) {
    return (
      <Center height={{ base: "50vh", lg: "90vh" }}>
        <Spinner size="xl" />
      </Center>
    );
  }

  if (existingPost.lifecycle === "completed") {
    return (
      <Center height={{ base: "50vh", lg: "90vh" }}>
        <Stack
          alignItems="center"
          border="1px"
          borderColor="gray.300"
          borderRadius="md"
          padding={10}
        >
          <Icon as={FiAlertTriangle} boxSize="16" color="gray.600" />
          <Heading size="md">Oops.</Heading>
          <Text pb={2}>This post has already been submitted to Reddit.</Text>
          <Button
            as={Link}
            colorScheme="gray"
            iconSpacing="1"
            leftIcon={<FiArrowLeft fontSize="1.25em" />}
            size="xs"
            to={Paths.ScheduledPosts}
            variant="outline"
          >
            Return to Posts
          </Button>
        </Stack>
      </Center>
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

  return (
    <StandalonePostForm
      actionType="edit"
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
      }}
      onSubmit={async (state, validationRules, bypassWarnings, retry) => {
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
          reloadRedditPostContext(contextDispatch);
          generateNotification(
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
          showTypedApiError(
            toast,
            applicationContext,
            "Update Failed",
            response,
            false,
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
              submitAnyway: async () => await retry(true),
              warnings: response.warnings,
            });
          }
        } else {
          showTypedApiError(
            toast,
            applicationContext,
            "Update Failed",
            response,
            false,
          );
        }
        return false;
      }}
      showCancelButton
      showPostType
      showSecondaryButton={false}
      title="Edit Post"
    />
  );
}

function splitDate(isoDate: string, timezone: string | undefined) {
  let date = DateTime.fromISO(isoDate).setZone(timezone);
  const hours = date.hour;
  const minutes = date.minute;
  date = date.set({
    hour: 0,
    minute: 0,
    second: 0,
    millisecond: 0,
  });
  date = date.setZone(undefined, { keepLocalTime: true });
  return {
    day: date.toJSDate(),
    hours,
    minutes,
  };
}
