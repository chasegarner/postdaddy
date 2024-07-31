import { Stack } from "@chakra-ui/react";
import React from "react";
import { useCampaignPostEditor } from "../hooks";
import { FormSubredditSelect } from "../controls/FormSubredditSelect";
import { getInitialDate } from "../shared";
import { useCampaignContext } from "./CampaignContext";
import { FormPostFlair } from "../controls/FormPostFlair";
import { BaseCampaignPostState } from "../../../model/standalone";

type Props = {
  id: string;
  parentValues: BaseCampaignPostState;
  timezone: string | undefined;
  closable: boolean;
};

export function CampaignPost(props: Props) {
  const { parentValues, timezone } = props;
  const {} = useCampaignContext();

  // Problem: Text, link, and file errors are normally displayed within those form fields, cannot here since
  // There are no form controls
  // Show under the subreddit selection instead?

  const managed = useCampaignPostEditor({
    inheritedState: {
      type: parentValues.type,
      // We've chosen to not allow title-sharing because it promotes spam-like behavior
      // It puts the user's account in jeopardy and it turns users off
      title: "",
      text: parentValues.text,
      link: parentValues.link,
      fileId: parentValues.fileId,
      stagedSubreddit: "",
      subreddit: "",
      nsfw: parentValues.nsfw,
      // Thes are local to individual campaign posts since the rules for these are different per subreddit
      // They could be overridden from the parent in the future.
      spoilers: false,
      originalContent: false,
      // For simplicity, we won't allow overwriting this (for now?)
      repliesToInbox: parentValues.repliesToInbox,
      account: parentValues.account,
      day: getInitialDate(null, timezone),
      hour: undefined,
      minute: undefined,
      // Neither of my main competitors allow this to be set at the global level, so I'll copy that,
      // although I may not understand the reason. It keeps overall complexity lower.
      postDeletionEnabled: false,
      postDeletionKarmaThresholdEnabled: false,
      autodeletionIntervalInHours: 24,
      autodeletionKarmaThreshold: 10,
      // We're disallowing global comments because this can also look like spam
      addComment: false,
      comment: "",
      flairId: undefined,
    },
    timezone,
  });

  React.useEffect(() => {
    // TODO: Synchronize parent values that are immutable or are not overridden by form fields
    managed.formik.setValues({
      ...managed.formik.values,
      account: parentValues.account,
      type: parentValues.type,
      text: parentValues.text,
      link: parentValues.link,
      fileId: parentValues.fileId,
      nsfw: parentValues.nsfw,
      repliesToInbox: parentValues.repliesToInbox,
    });
  }, [
    parentValues.account,
    parentValues.type,
    parentValues.text,
    parentValues.link,
    parentValues.fileId,
    parentValues.nsfw,
    parentValues.repliesToInbox,
  ]);

  return (
    <Stack
      direction="column"
      p="4"
      spacing="4"
      backgroundColor="bg-surface"
      borderRadius="lg"
      borderWidth="1px"
    >
      <FormSubredditSelect
        formik={managed.formik}
        subredditError={managed.subreddit.accessError}
        subredditLoading={managed.subreddit.loading}
        mode="placeholder"
      />
      <FormPostFlair
        formik={managed.formik}
        subredditName={managed.subreddit.displayName}
        linkFlair={managed.subreddit.linkFlair}
        mode="placeholder"
      />
    </Stack>
  );
}
