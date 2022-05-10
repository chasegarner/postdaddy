import { useToast } from "@chakra-ui/react";
import { Response } from "superagent";
import {
  generateNotification,
  NotificationType,
} from "../../context/NotificationContext";
import { CreateStandalonePostState } from "../../model/standalone";
import { Paths } from "../../routes";
import { runPostRequest, runPutRequest } from "../../utils";

export async function submitForm(
  state: CreateStandalonePostState,
  id: string | undefined,
  toast: ReturnType<typeof useToast>
) {
  let response: Response;
  const payload = buildPayload(state);
  try {
    if (id !== undefined) {
      response = await runPutRequest(
        `https://api.${SERVICE_URL}/v1/reddit/posts`,
        payload,
        { id: id }
      );
    } else {
      response = await runPostRequest(
        `https://api.${SERVICE_URL}/v1/reddit/posts`,
        payload
      );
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

function buildPayload(state: CreateStandalonePostState) {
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
      payload["content"] = state.content;
      break;
  }

  payload["subreddit"] = state.subreddit;
  payload["nsfw"] = state.nsfw;
  payload["spoilers"] = state.spoilers;
  payload["original_content"] = state.originalContent;
  payload["send_replies_to_inbox"] = state.repliesToInbox;

  return {
    account: state.account,
    scheduled_date: makeDateFromData(state.day, state.hour, state.minute),
    content: payload,
  };
}

function makeDateFromData(day: Date, hour: number, minute: number) {
  day.setHours(hour, minute, 0, 0);
  const dateString = day.toISOString();
  return dateString.replace(/\.\d{3}/, "");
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
