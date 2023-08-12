import { PostBodyContentsUiLayer, ValidatedPostStub } from "../../model/posts";
import * as Yup from "yup";
import { DateTime } from "luxon";
import { CreateStandalonePostSchema } from "../../model/standalone";

export function convertPostStubToYupFormat(
  stub: ValidatedPostStub,
  timezone: string,
): Yup.InferType<CreateStandalonePostSchema> {
  const postData = stub.data;
  const date = postData.scheduled_date;
  const userLang = navigator.language;
  const display = DateTime.fromISO(date, {
    zone: "UTC",
  }).setZone(timezone, {
    keepLocalTime: true,
  });

  const hour = display.isValid ? display.get("hour") : undefined;
  const minute = display.isValid ? display.get("minute") : undefined;

  const day = display.isValid
    ? display.set({ hour: 0, minute: 0 }).toJSDate()
    : undefined;

  const { type } = buildContentField(stub);

  return {
    title: postData.content.title,
    text: postData.content.text ?? "",
    link: postData.content.link ?? "",
    fileId: postData.content.file_id ?? "",
    subreddit: postData.content.subreddit,
    nsfw: postData.content.nsfw,
    originalContent: postData.content.original_content,
    spoilers: postData.content.spoilers,
    repliesToInbox: postData.content.send_replies_to_inbox,
    hour: hour as number,
    minute,
    day: day as Date,
    type: type,
    account: postData.account,
    autodeletionKarmaThreshold:
      postData.deletion_options?.karma_threshold ?? 10,
    autodeletionIntervalInHours:
      postData.deletion_options?.interval_in_hours ?? 24,
    postDeletionEnabled: postData.deletion_options !== null,
    postDeletionKarmaThresholdEnabled:
      typeof postData.deletion_options?.karma_threshold === "number",
    addComment: postData.content.comments
      ? postData.content.comments.length > 0
      : false,
    comment: postData.content.comments?.[0]?.body ?? "",
    flairId: postData.content.flair ?? undefined,
  };
}

export function buildContentField(
  stub: ValidatedPostStub,
): PostBodyContentsUiLayer {
  if (stub.data.content.link !== null) {
    return {
      type: "link",
      link: stub.data.content.link,
    };
  } else if (stub.data.content.file_id !== null) {
    if (stub.display?.media_file_info === undefined) {
      return {
        type: "media",
        info: null,
      };
    }
    return {
      type: "media",
      info: stub.display.media_file_info,
    };
  } else {
    return {
      type: "text",
      text: stub.data.content.text ?? "",
    };
  }
}
