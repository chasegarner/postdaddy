import { useToast } from "@chakra-ui/react";
import React from "react";
import { useSearchParams } from "react-router-dom";
import { CreateStandalonePostSchema } from "../../model/standalone";
import { Paths } from "../../routes";
import { fromMonthDay } from "../../utilities/date";
import { getPathFromSearch, submitForm } from "./shared";
import StandalonePostForm from "./StandalonePostForm";

export function CreatePostView() {
  const [searchParams, setSearchParams] = useSearchParams();

  const initialDateParam = searchParams.get("initialDate");
  const initialDate = initialDateParam
    ? fromMonthDay(initialDateParam) ?? new Date()
    : new Date();
  initialDate.setHours(0, 0, 0, 0);

  const returnToParam = searchParams.get("returnTo");
  const returnTo = returnToParam
    ? getPathFromSearch(returnToParam)
    : Paths.ScheduledPosts;

  const toast = useToast();
  return (
    <StandalonePostForm
      title="Create Post"
      description="Create a new standalone post."
      actionName="Schedule"
      showPostType={true}
      showSecondaryButton={true}
      showCancelButton={false}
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
      onSubmit={async (state) => await submitForm(state, undefined, toast)}
      onSubmitLocation={returnTo}
    />
  );
}
