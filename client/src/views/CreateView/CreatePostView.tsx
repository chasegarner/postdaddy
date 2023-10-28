import { useToast } from "@chakra-ui/react";
import React from "react";
import { useSearchParams } from "react-router-dom";
import {
  reloadRedditPostContext,
  useApplicationContext,
  useContextDispatch,
} from "../../context/UserInfoContext";
import { fromMonthDay, nowWithTimezoneOffset } from "../../utilities/date";
import { submitForm } from "./shared";
import { StandalonePostForm } from "./StandalonePostForm";
import {
  NotificationType,
  generateNotification,
  showTypedApiError,
} from "../../context/NotificationContext";
import { setPageTitle } from "../../utilities/title";
import { sleep } from "../../utilities/async";
import { getTypedErrorResponse } from "../../api/error";
import { useActionModal } from "../../components/ActionDialog";
import { OutOfPostsModal } from "./components/OutOfPostsModal";

export function CreatePostView() {
  const appContext = useApplicationContext();
  const timezone = appContext.user.settings.timezone ?? undefined;
  const [searchParams] = useSearchParams();
  const contextDispatch = useContextDispatch();

  const { pushModal } = useActionModal();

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

  const toast = useToast();

  React.useEffect(() => {
    setPageTitle("Create Post");
  }, []);

  return (
    <StandalonePostForm
      actionType="create"
      initialValues={{
        type: fileId === "" ? "link" : "media",
        title: "",
        link: "",
        fileId,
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
      }}
      onSubmit={async (state, validationRules) => {
        const [success, response] = await submitForm(
          state,
          validationRules,
          undefined,
          timezone,
        );
        if (success) {
          // The use of sleep(...) here and below is to allow Dynamo GSIs time to become fully consistent.
          // I hate it, but it's the best solution outside of additional time and complexity.
          await sleep(2_000);
          reloadRedditPostContext(contextDispatch);
          generateNotification(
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
        const typedError = getTypedErrorResponse(response);
        if (
          typedError !== undefined &&
          typedError.type == "post-limit-exceeded"
        ) {
          pushModal(OutOfPostsModal, {
            dateRange: typedError.error.date_range,
            limit: typedError.error.limit,
          });
        } else {
          showTypedApiError(toast, appContext, "Post Failed", response, false);
        }
        return false;
      }}
      showCancelButton={false}
      showPostType
      showSecondaryButton
      title="Create Post"
    />
  );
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

function getInitialDate(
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
