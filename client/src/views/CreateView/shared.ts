import { useToast } from "@chakra-ui/react";
import { useFormik } from "formik";
import { DateTime } from "luxon";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../context/NotificationContext";
import {
  CreateStandalonePostSchema,
  CreateStandalonePostState,
} from "../../model/standalone";
import { RedditPostValidationRules } from "../../model/validation";
import { Paths } from "../../routes";
import * as Yup from "yup";
import {
  createStandalonePost,
  CreateStandalonePostPayload,
  editStandalonePost,
} from "../../api/post";
import { DeletionOptions } from "../../model/posts";
import { sleep } from "../../utils";

// TODO: Some things in here are verified by the rules and others are not. Should probably be one way or the other.
// I've put them in here so I don't have to nuke the contents of the content box in the form if it's a title only
// subreddit.

export async function submitForm(
  state: CreateStandalonePostState,
  validationRules: RedditPostValidationRules | undefined,
  id: string | undefined,
  timezone: string | undefined,
  toast: ReturnType<typeof useToast>
) {
  if (id === undefined) {
    return createPost(state, validationRules, timezone, toast);
  } else {
    return editPost(state, validationRules, id, timezone, toast);
  }
}

async function createPost(
  state: CreateStandalonePostState,
  validationRules: RedditPostValidationRules | undefined,
  timezone: string | undefined,
  toast: ReturnType<typeof useToast>
) {
  const payload = buildCreatePostRequestFromFormState(
    state,
    validationRules,
    timezone
  );
  const [success, response] = await createStandalonePost(payload);

  if (success) {
    // The use of sleep(...) here and below is to allow Dynamo GSIs time to become fully consistent.
    // I hate it, but it's the best solution outside of additional time and complexity.
    await sleep(2000);
    generateNotification(
      {
        title: "Post Scheduled",
        description: "The operation completed successfully.",
        type: NotificationType.Success,
        hasClose: true,
      },
      toast
    );
    return true;
  } else {
    showApiError(toast, "Failed to schedule post.", response);
    return false;
  }
}

async function editPost(
  state: CreateStandalonePostState,
  validationRules: RedditPostValidationRules | undefined,
  id: string,
  timezone: string | undefined,
  toast: ReturnType<typeof useToast>
) {
  const payload = buildCreatePostRequestFromFormState(
    state,
    validationRules,
    timezone
  );
  const [success, response] = await editStandalonePost(id, payload);

  if (success) {
    await sleep(2000);
    generateNotification(
      {
        title: "Post Updated",
        description: "The operation completed successfully.",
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
}

export function buildCreatePostRequestFromFormState(
  state: CreateStandalonePostState,
  validationRules: RedditPostValidationRules | undefined,
  timezone: string | undefined
): CreateStandalonePostPayload {
  let link: string | null = null;
  let text: string | null = null;
  let fileId: string | null = null;
  switch (state.type) {
    case "link":
      link = state.link!;
      break;
    case "media":
      fileId = state.fileId!;
      break;
    case "text":
      if (
        validationRules === undefined ||
        validationRules.text_body_mode !== "title_only"
      ) {
        text = state.text!;
      }
      break;
  }

  const spoilers =
    validationRules === undefined
      ? state.spoilers
      : validationRules.spoilers_enabled
      ? state.spoilers
      : false;

  let originalContent: boolean;
  if (validationRules) {
    if (validationRules.original_content_required) {
      originalContent = true;
    } else if (validationRules.original_content_enabled) {
      originalContent = state.originalContent;
    } else {
      originalContent = false;
    }
  } else {
    originalContent = state.originalContent;
  }

  let deletionOptions: DeletionOptions | undefined = undefined;
  if (state.postDeletionEnabled) {
    deletionOptions = {
      interval_in_hours: state.autodeletionIntervalInHours!,
      karma_threshold: state.postDeletionKarmaThresholdEnabled
        ? state.autodeletionKarmaThreshold!
        : null,
    };
  }

  return {
    account: state.account,
    scheduled_date: makeDateFromData(
      state.day,
      state.hour!,
      state.minute!,
      timezone
    ),
    content: {
      title: state.title,
      text,
      link,
      file_id: fileId,
      subreddit: state.subreddit,
      nsfw: state.nsfw,
      spoilers: spoilers,
      original_content: originalContent,
      send_replies_to_inbox: state.repliesToInbox,
      comments: state.addComment ? [{ body: state.comment! }] : null,
      flair: state.flairId ?? null,
    },
    deletion_options: deletionOptions,
    guardrails: validationRules !== undefined,
  };
}

function makeDateFromData(
  day: Date,
  hour: number,
  minute: number,
  timezone: string | undefined
) {
  let date = DateTime.fromJSDate(day).setZone(timezone, {
    keepLocalTime: true,
  });
  date = date.set({
    hour,
    minute,
    second: 0,
    millisecond: 0,
  });
  return date.toISO()!;
}

export function getPathFromSearch(pathId: string) {
  switch (pathId) {
    case "list":
      return Paths.ScheduledPosts;
    // case "calendar":
    //   return Paths.Calendar;
    default:
      return Paths.ScheduledPosts;
  }
}

export type FormikType = ReturnType<
  typeof useFormik<Yup.InferType<CreateStandalonePostSchema>>
>;
