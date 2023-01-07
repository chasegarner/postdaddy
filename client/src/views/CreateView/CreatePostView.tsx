import { useToast } from "@chakra-ui/react";
import React from "react";
import { useSearchParams } from "react-router-dom";
import { useUserInfo } from "../../context/UserInfoContext";
import { Paths } from "../../routes";
import { fromMonthDay, nowWithTimezoneOffset } from "../../utilities/date";
import { getPathFromSearch, submitForm } from "./shared";
import { StandalonePostForm } from "./StandalonePostForm";

export function CreatePostView() {
  const userInfo = useUserInfo();
  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;
  const [searchParams, setSearchParams] = useSearchParams();

  const initialDateParam = searchParams.get("initialDate");
  const defaultDate = nowWithTimezoneOffset(timezone).toJSDate();
  const initialDate = initialDateParam
    ? fromMonthDay(initialDateParam) ?? defaultDate
    : defaultDate;
  initialDate.setHours(0, 0, 0, 0);

  const returnToParam = searchParams.get("returnTo");
  const returnTo = returnToParam
    ? getPathFromSearch(returnToParam)
    : Paths.ScheduledPosts;

  const contentParam = searchParams.get("content");
  const fileId = contentParam ?? "";

  const toast = useToast();
  return (
    <StandalonePostForm
      title="Create Post"
      description="Create a new standalone post."
      actionName="Schedule"
      showPostType={true}
      showSecondaryButton={true}
      showCancelButton={false}
      initialValues={{
        type: fileId === "" ? "link" : "media",
        title: "",
        link: "",
        fileId: fileId,
        subreddit: "",
        nsfw: false,
        spoilers: false,
        originalContent: false,
        repliesToInbox: false,
        account: "",
        day: initialDate,
        hour: undefined as unknown as number,
        minute: undefined,
        content: "",
        postDeletionEnabled: false,
        postDeletionKarmaThresholdEnabled: false,
        autodeletionIntervalInHours: 24,
        autodeletionKarmaThreshold: 10,
        addComment: false,
        comment: "",
      }}
      onSubmit={async (state, validationRules) =>
        await submitForm(state, validationRules, undefined, timezone, toast)
      }
      onSubmitLocation={returnTo}
    />
  );
}
