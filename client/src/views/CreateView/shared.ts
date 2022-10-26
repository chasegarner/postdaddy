import { useToast } from "@chakra-ui/react";
import { useFormik } from "formik";
import { DateTime } from "luxon";
import { Response } from "superagent";
import { getApiEndpoint } from "../../api/base";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import {
  CreateStandalonePostSchema,
  CreateStandalonePostState,
} from "../../model/standalone";
import { RedditPostValidationRules } from "../../model/validation";
import { Paths } from "../../routes";
import { NoDataError, runPostRequest, runPutRequest } from "../../utils";
import * as Yup from "yup";

// TODO: Some things in here are verified by the rules and others are not. Should probably be one way or the other.
// I've put them in here so I don't have to nuke the contents of the content box in the form if it's a title only
// subreddit.

export async function submitForm(
  state: CreateStandalonePostState,
  validationRules: RedditPostValidationRules,
  id: string | undefined,
  timezone: string | undefined,
  toast: ReturnType<typeof useToast>
) {
  // TODO: This is all the legacy way of handling calls and types...
  let response: Response | NoDataError;
  const payload = buildPayload(state, validationRules, timezone);
  try {
    if (id !== undefined) {
      response = await runPutRequest(getApiEndpoint("reddit/posts"), payload, {
        id: id,
      });
    } else {
      response = await runPostRequest(getApiEndpoint("reddit/posts"), payload);
    }
    if (response.status === "no-response") {
      return false;
    }
  } catch (error) {
    let errorReason: string;
    if (error instanceof Error) {
      errorReason = error.message;
    } else if (typeof error === "string") {
      errorReason = error;
    } else {
      errorReason = "An error occurred";
    }
    dispatchError(errorReason, toast);
    return false;
  }
  if (response.statusCode == 200) {
    generateNotification(
      {
        title: "Post Scheduled",
        description: "The operation completed successfully.",
        type: NotificationType.Informational,
        hasClose: true,
      },
      toast
    );
    return true;
  } else {
    dispatchError(response.body["error"], toast);
    return false;
  }
}

function dispatchError(
  errorReason: string,
  toast: ReturnType<typeof useToast>
) {
  console.log("Failed");
  generateNotification(
    {
      title: "Oops",
      description: JSON.stringify(errorReason),
      type: NotificationType.Error,
      hasClose: true,
    },
    toast
  );
}

function buildPayload(
  state: CreateStandalonePostState,
  validationRules: RedditPostValidationRules,
  timezone: string | undefined
) {
  const payload: any = {
    title: state.title,
  };

  switch (state.type) {
    case "link":
      payload["link"] = state.link;
      break;
    case "image":
      payload["link"] = state.imageLink;
    case "text":
      if (validationRules.subreddit.text_body_mode !== "title_only") {
        payload["content"] = state.content;
      }
      break;
  }

  payload["subreddit"] = state.subreddit;
  payload["nsfw"] = state.nsfw;

  if (validationRules.subreddit.spoilers_enabled) {
    payload["spoilers"] = state.spoilers;
  } else {
    payload["spoilers"] = false;
  }

  if (validationRules.subreddit.original_content_required) {
    payload["original_content"] = true;
  } else if (validationRules.subreddit.original_content_enabled) {
    payload["original_content"] = state.originalContent;
  } else {
    payload["original_content"] = false;
  }

  payload["send_replies_to_inbox"] = state.repliesToInbox;

  if (state.addComment) {
    payload["comment"] = state.comment;
  }

  const rv: any = {
    account: state.account,
    scheduled_date: makeDateFromData(
      state.day,
      state.hour,
      state.minute,
      timezone
    ),
    content: payload,
  };

  if (state.postDeletionEnabled) {
    rv.deletion_options = {
      interval_in_hours: state.autodeletionIntervalInHours,
    };
    if (state.postDeletionKarmaThresholdEnabled) {
      rv.deletion_options.karma_threshold = state.autodeletionKarmaThreshold;
    }
  }

  return rv;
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
  return date.toISO();
}

export function getPathFromSearch(pathId: string) {
  switch (pathId) {
    case "list":
      return Paths.ScheduledPosts;
    case "calendar":
      return Paths.Calendar;
    default:
      return Paths.ScheduledPosts;
  }
}

export type FormikType = ReturnType<
  typeof useFormik<Yup.InferType<CreateStandalonePostSchema>>
>;
