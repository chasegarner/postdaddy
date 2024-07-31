import { Divider, Stack, useToast } from "@chakra-ui/react";
import React from "react";
import * as Yup from "yup";
import { AsyncApiResponse } from "@/api/base";
import { UpdatePendingPostResponse } from "@/api/bulk";
import { CreateStandalonePostPayload } from "@/api/post";
import { LinkFlair } from "@/api/subreddits";
import { ManagableDialogProps } from "@/components/ActionDialog";
import { DialogBox } from "@/components/DialogBox";
import { showErrorNotification } from "@/context/NotificationContext";
import { useBeforeUnload } from "@/hooks/unload";
import {
  CreateStandalonePostSchema,
  CreateStandalonePostState,
} from "@/model/standalone";
import { RedditPostValidationRules } from "@/model/validation";
import { FormLinkInput } from "./controls/FormLinkInput";
import { FormPostFlair } from "./controls/FormPostFlair";
import { FormPostTags } from "./controls/FormPostTags";
import { FormPostTypeRadio } from "./controls/FormPostTypeRadio";
import { FormRedditAccountSelect } from "./controls/FormRedditAccountSelect";
import { FormSubredditSelect } from "./controls/FormSubredditSelect";
import { FormTextBodyInput } from "./controls/FormTextBodyInput";
import { FormTitleInput } from "./controls/FormTitleInput";
import { useBasePostEditor } from "./hooks";
import { buildCreatePostRequestFromFormState } from "./shared";
import { FormImageInput } from "./controls/FormImageInput";
import { useQueryClient } from "@tanstack/react-query";
import { Query } from "@/query";
import { FormIncludeComment } from "./controls/FormIncludeComment";
import { FormPostAutoDeletion } from "./controls/FormPostAutoDeletion";
import { FormScheduledDateInput } from "./controls/FormScheduledDateInput";
import { FormRedditPostOptions } from "./controls/FormRedditPostOptions";

export interface UpdatePostDialogContentsProps<
  T extends CreateStandalonePostSchema,
> {
  initialValues: Yup.InferType<T>;
  initialFlair: LinkFlair | null;
  index: number;
  updateRow: (
    payload: CreateStandalonePostPayload,
    index: number,
  ) => AsyncApiResponse<UpdatePendingPostResponse>;
}

type Props<T extends CreateStandalonePostSchema> =
  UpdatePostDialogContentsProps<T> & ManagableDialogProps;

export function UpdatePostDialogContents<T extends CreateStandalonePostSchema>(
  props: Props<T>,
) {
  const toast = useToast();
  const [loading, setLoading] = React.useState(false);
  const [flair, setFlair] = React.useState<LinkFlair | null>(
    props.initialFlair,
  );

  const queryClient = useQueryClient();

  async function updatePost(
    state: CreateStandalonePostState,
    validationRules: RedditPostValidationRules,
    newFlair: LinkFlair | null,
  ) {
    setLoading(true);

    const errors = await managed.formik.validateForm();
    if (Object.keys(errors).length > 0) {
      setLoading(false);
      return;
    }

    const payload = buildCreatePostRequestFromFormState(
      state,
      validationRules,
      "UTC",
      true,
    );

    const [success, response] = await props.updateRow(payload, props.index);

    if (success) {
      queryClient.invalidateQueries([Query.QueueSubredditFilters]);
      props.onClose();
    } else {
      showErrorNotification(toast, "Failed to update pending post.", response);
    }

    setLoading(false);
  }

  const managed = useBasePostEditor({
    initialValues: props.initialValues,
    formAutoRespondsToValidationRules: false,
    startTouched: "all",
  });

  const isBlocked = managed.formik.dirty;
  useBeforeUnload(
    "Are you sure you want to quit editing? This post will not be saved.",
    isBlocked,
  );

  return (
    <DialogBox
      awaiting={loading}
      isOpen={props.isOpen}
      modalProps={{ size: "3xl" }}
      okButtonAction={async () => {
        if (managed.subreddit.validationRules === undefined) {
          return;
        }
        await updatePost(
          managed.formik.values,
          managed.subreddit.validationRules,
          flair,
        );
      }}
      okButtonProps={{
        isDisabled:
          !managed.formik.isValid ||
          !managed.formik.dirty ||
          managed.subreddit.validationRules === undefined,
      }}
      okButtonTitle="Update Post"
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      shouldRemoveClose
      title="Update Post"
    >
      <Stack spacing={4}>
        <FormRedditAccountSelect
          formik={managed.formik}
          highlightEmpty
          showAddNewAccount={false}
          mode="placeholder"
        />

        <Stack p="4" spacing="4" borderRadius="lg" borderWidth="1px">
          <FormSubredditSelect
            formik={managed.formik}
            subredditError={managed.subreddit.accessError}
            subredditLoading={managed.subreddit.loading}
            mode="placeholder"
          />
          <Divider />
          <FormPostTypeRadio
            formik={managed.formik}
            reactive={false}
            validationRules={managed.subreddit.validationRules}
            fullWidth={true}
          />
          <FormTitleInput
            formik={managed.formik}
            overriddenLength={
              managed.subreddit.validationRules?.title_max_length ?? undefined
            }
            mode="placeholder"
          />
          {managed.formik.values.type === "text" && (
            <FormTextBodyInput
              formik={managed.formik}
              reactive={false}
              validationRules={managed.subreddit.validationRules}
              mode="placeholder"
            />
          )}
          {managed.formik.values.type === "link" && (
            <FormLinkInput formik={managed.formik} mode="placeholder" />
          )}
          {managed.formik.values.type === "media" && (
            <FormImageInput
              formik={managed.formik}
              validationRules={managed.subreddit.validationRules}
              selectedFile={managed.media.file}
              setSelectedFile={managed.media.setFile}
              mode="placeholder"
              subredditName={managed.subreddit.displayName}
              accountName={managed.formik.values.account}
              warnings={managed.warnings.fields.file_id}
            />
          )}
          <FormPostFlair
            formik={managed.formik}
            linkFlair={managed.subreddit.linkFlair}
            onSelect={(flair) => setFlair(flair ?? null)}
            mode="placeholder"
            subredditName={managed.subreddit.displayName}
          />
          <FormPostTags
            formik={managed.formik}
            reactive={false}
            validationRules={managed.subreddit.validationRules}
            nsfwLocked={managed.media.nsfwLocked}
            mode={"placeholder"}
          />
          <Divider />
          <FormRedditPostOptions
            formik={managed.formik}
            flexProps={{
              px: 1,
            }}
          />
        </Stack>
        <FormScheduledDateInput
          formik={managed.formik}
          timezone={managed.timezone}
          use24HourTime={managed.use24HourTime}
          singleRow={false}
          subredditName={managed.subreddit.displayName}
          accountName={managed.formik.values.account}
          warnings={managed.warnings.fields.scheduled_date}
        />
        <FormIncludeComment formik={managed.formik} />
        <FormPostAutoDeletion formik={managed.formik} />
      </Stack>
    </DialogBox>
  );
}
