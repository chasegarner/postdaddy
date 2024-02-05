import { useFormik } from "formik";
import { DateTime } from "luxon";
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
import { fromMonthDay, nowWithTimezoneOffset } from "../../utilities/date";

// TODO: Some things in here are verified by the rules and others are not. Should probably be one way or the other.
// I've put them in here so I don't have to nuke the contents of the content box in the form if it's a title only
// subreddit.

export async function createPost(
  state: CreateStandalonePostState,
  validationRules: RedditPostValidationRules | undefined,
  timezone: string | undefined,
  bypassWarnings: boolean,
) {
  const payload = buildCreatePostRequestFromFormState(
    state,
    validationRules,
    timezone,
    bypassWarnings,
  );

  return await createStandalonePost(payload);
}

export async function editPost(
  state: CreateStandalonePostState,
  validationRules: RedditPostValidationRules | undefined,
  id: string,
  timezone: string | undefined,
  bypassWarnings: boolean,
) {
  const payload = buildCreatePostRequestFromFormState(
    state,
    validationRules,
    timezone,
    bypassWarnings,
  );
  return await editStandalonePost(id, payload);
}

export function buildCreatePostRequestFromFormState(
  state: CreateStandalonePostState,
  validationRules: RedditPostValidationRules | undefined,
  timezone: string | undefined,
  bypassWarnings: boolean,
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

  let deletionOptions: DeletionOptions | undefined;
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
      timezone,
    ),
    content: {
      title: state.title,
      text,
      link,
      file_id: fileId,
      subreddit: state.subreddit,
      nsfw: state.nsfw,
      spoilers,
      original_content: originalContent,
      send_replies_to_inbox: state.repliesToInbox,
      comments: state.addComment ? [{ body: state.comment! }] : null,
      flair: state.flairId ?? null,
    },
    deletion_options: deletionOptions,
    guardrails: validationRules !== undefined,
    bypass_warnings: bypassWarnings ? true : undefined,
  };
}

function makeDateFromData(
  day: Date,
  hour: number,
  minute: number,
  timezone: string | undefined,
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

export function splitDate(isoDate: string, timezone: string | undefined) {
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

export function getInitialDate(
  initialDateParam: string | null,
  timezone: string | undefined,
) {
  const defaultDate = nowWithTimezoneOffset(timezone).toJSDate();

  const initialDate = initialDateParam
    ? fromMonthDay(initialDateParam) ?? defaultDate
    : defaultDate;
  initialDate.setHours(0, 0, 0, 0);

  return initialDate;
}

export function buildCleanFormState(
  existingState: CreateStandalonePostState,
  timezone: string | undefined,
): CreateStandalonePostState {
  return {
    type: existingState.type,
    title: "",
    link: "",
    fileId: "",
    stagedSubreddit: "",
    subreddit: "",
    nsfw: false,
    spoilers: false,
    originalContent: false,
    repliesToInbox: false,
    account: "",
    day: getInitialDate(null, timezone),
    hour: undefined,
    minute: undefined,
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
