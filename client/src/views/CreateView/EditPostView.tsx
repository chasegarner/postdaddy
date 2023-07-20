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
import { Link, useParams, useSearchParams } from "react-router-dom";
import { getPost } from "../../api/post";
import {
  useContextDispatch,
  useDatePreferences,
  reloadRedditPostContext,
} from "../../context/UserInfoContext";
import { PostRow } from "../../model/posts";
import { Paths } from "../../routes";
import { setPageTitle, sleep } from "../../utils";
import { getPathFromSearch, submitForm } from "./shared";
import { StandalonePostForm } from "./StandalonePostForm";
import {
  NotificationType,
  generateNotification,
  showApiError,
} from "../../context/NotificationContext";

export function EditPostView() {
  const params = useParams<{ postId: string }>();
  const [error, setError] = React.useState<number | undefined>(undefined);
  const [existingPost, setExistingPost] = React.useState<PostRow | undefined>(
    undefined
  );

  const [searchParams] = useSearchParams();

  const { timezone } = useDatePreferences();
  const contextDispatch = useContextDispatch();

  const returnToParam = searchParams.get("returnTo");
  const returnTo = returnToParam
    ? getPathFromSearch(returnToParam)
    : Paths.ScheduledPosts;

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

  if (error !== undefined) {
    if (error === 400 || error === 404) {
      return (
        <Center height={{ base: "50vh", lg: "90vh" }}>
          <Stack
            padding={10}
            border={"1px"}
            borderColor={"gray.300"}
            borderRadius={"md"}
            alignItems={"center"}
          >
            <Icon color={"gray.600"} boxSize={"16"} as={FiAlertTriangle}></Icon>
            <Heading size={"md"}>404'd.</Heading>
            <Text textAlign={"center"} pb={2}>
              The post you've requested does not exist.
            </Text>
            <Button
              as={Link}
              to={Paths.ScheduledPosts}
              colorScheme={"gray"}
              iconSpacing="1"
              size={"xs"}
              variant={"outline"}
              leftIcon={<FiArrowLeft fontSize="1.25em" />}
            >
              {"Return to Posts"}
            </Button>
          </Stack>
        </Center>
      );
    }
  }

  if (!existingPost) {
    return (
      <Center height={{ base: "50vh", lg: "90vh" }}>
        <Spinner size={"xl"} />
      </Center>
    );
  }

  if (existingPost.lifecycle === "completed") {
    return (
      <Center height={{ base: "50vh", lg: "90vh" }}>
        <Stack
          padding={10}
          border={"1px"}
          borderColor={"gray.300"}
          borderRadius={"md"}
          alignItems={"center"}
        >
          <Icon color={"gray.600"} boxSize={"16"} as={FiAlertTriangle}></Icon>
          <Heading size={"md"}>Oops.</Heading>
          <Text pb={2}>This post has already been submitted to Reddit.</Text>
          <Button
            as={Link}
            to={Paths.ScheduledPosts}
            colorScheme={"gray"}
            iconSpacing="1"
            size={"xs"}
            variant={"outline"}
            leftIcon={<FiArrowLeft fontSize="1.25em" />}
          >
            {"Return to Posts"}
          </Button>
        </Stack>
      </Center>
    );
  }

  const { day, hours, minutes } = splitDate(
    existingPost.date_scheduled,
    timezone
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
      title="Edit Post"
      actionType="edit"
      showPostType={true}
      showSecondaryButton={false}
      showCancelButton={true}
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
        day: day,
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
      onSubmit={async (state, validationRules) => {
        const [success, response] = await submitForm(
          state,
          validationRules,
          params["postId"],
          timezone
        );
        if (success) {
          await sleep(2000);
          reloadRedditPostContext(contextDispatch);
          generateNotification(
            {
              title: "Post Updated",
              description: "The post was edited successfully.",
              type: NotificationType.Success,
              hasClose: true,
            },
            toast
          );
          return true;
        } else {
          showApiError(toast, "Failed to update post.", response);
          return false;
        }
      }}
      onSubmitLocation={returnTo}
      newPost={false}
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
    hours: hours,
    minutes: minutes,
  };
}
