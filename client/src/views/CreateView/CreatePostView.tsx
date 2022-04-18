import React from "react";
import { useNotificationInfo } from "../../context/NotificationContext";
import { CreateStandalonePostSchema } from "../../model/standalone";
import { submitForm } from "./shared";
import StandalonePostForm from "./StandalonePostForm";

export function CreatePostView() {
  const initialDate = new Date();
  initialDate.setHours(0, 0, 0, 0);
  const notificationInfo = useNotificationInfo();
  return (
    <StandalonePostForm
      title="Create Post"
      description="Create a new standalone post."
      actionName="Schedule"
      showPostType={true}
      showSecondaryButton={true}
      schema={CreateStandalonePostSchema}
      initialValues={{
        type: "link",
        title: "",
        link: "",
        imageLink: "",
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
      }}
      onSubmit={async (state) =>
        await submitForm(state, undefined, notificationInfo.dispatch)
      }
    />
  );
}
