import { Stack, useToast } from "@chakra-ui/react";
import React from "react";
import * as Yup from "yup";
import { AsyncApiResponse } from "../../api/base";
import { UpdatePendingPostResponse } from "../../api/bulk";
import { CreateStandalonePostPayload } from "../../api/post";
import { LinkFlair } from "../../api/subreddits";
import { ManagableDialogProps } from "../../components/ActionDialog";
import { DialogBox } from "../../components/DialogBox";
import { showApiError } from "../../context/NotificationContext";
import { useBeforeUnload } from "../../hooks/unload";
import {
  CreateStandalonePostSchema,
  CreateStandalonePostState,
} from "../../model/standalone";
import { RedditPostValidationRules } from "../../model/validation";
import { FormAutoCommentInput } from "./controls/FormAutoCommentInput";
import { FormDateInput } from "./controls/FormDateInput";
import { FormLinkInput } from "./controls/FormLinkInput";
import { FormMoreOptions } from "./controls/FormMoreOptions";
import { FormPostDeletionOptions } from "./controls/FormPostDeletionOptions";
import { FormPostFlair } from "./controls/FormPostFlair";
import { FormPostTags } from "./controls/FormPostTags";
import { FormPostTypeRadio } from "./controls/FormPostTypeRadio";
import { FormRedditAccountSelect } from "./controls/FormRedditAccountSelect";
import { FormSubredditSelect } from "./controls/FormSubredditSelect";
import { FormTextBodyInput } from "./controls/FormTextBodyInput";
import { FormTimeInput } from "./controls/FormTimeInput";
import { FormTitleInput } from "./controls/FormTitleInput";
import { useBasePostEditor } from "./hooks";
import { buildCreatePostRequestFromFormState } from "./shared";
import { FormImageInput } from "./controls/FormImageInput";
import { useQueryClient } from "@tanstack/react-query";
import { Query } from "../../query";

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
      showApiError(toast, "Failed to update pending post.", response);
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
        if (managed.validationRules === undefined) {
          return;
        }
        await updatePost(managed.formik.values, managed.validationRules, flair);
      }}
      okButtonProps={{
        isDisabled:
          !managed.formik.isValid ||
          !managed.formik.dirty ||
          managed.validationRules === undefined,
      }}
      okButtonTitle="Update Post"
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      shouldRemoveClose
      title="Update Post"
    >
      <Stack>
        <FormRedditAccountSelect
          changeContext={managed.onContextChange}
          formik={managed.formik}
          highlightEmpty
          showAddNewAccount={false}
          subredditLoading={managed.subredditLoading}
          mode="label"
        />
        <FormSubredditSelect
          changeContext={managed.onContextChange}
          clearSubredditError={managed.clearSubredditError}
          formik={managed.formik}
          lastSubreddit={managed.lastSubreddit}
          subredditError={managed.subredditError}
          subredditLoading={managed.subredditLoading}
          mode="label"
        />
        <FormPostTypeRadio
          formik={managed.formik}
          reactive={false}
          validationRules={managed.validationRules}
        />
        <FormTitleInput
          formik={managed.formik}
          overriddenLength={
            managed.validationRules?.title_max_length ?? undefined
          }
          mode="label"
        />
        {managed.formik.values.type === "text" && (
          <FormTextBodyInput
            formik={managed.formik}
            reactive={false}
            validationRules={managed.validationRules}
            mode="label"
          />
        )}
        {managed.formik.values.type === "link" && (
          <FormLinkInput formik={managed.formik} mode="label" />
        )}
        {managed.formik.values.type === "media" && (
          <FormImageInput
            formik={managed.formik}
            validationRules={managed.validationRules}
            selectedFile={managed.selectedFile}
            setSelectedFile={managed.setSelectedFile}
            mode="label"
          />
        )}
        <FormPostFlair
          formik={managed.formik}
          linkFlair={managed.linkFlair}
          onSelect={(flair) => setFlair(flair ?? null)}
          mode="label"
        />
        <FormDateInput formik={managed.formik} timezone={managed.timezone} />
        <FormTimeInput
          formik={managed.formik}
          lastSubreddit={managed.lastSubreddit}
          timezone={managed.timezone}
          use24HourTime={managed.use24HourTime}
        />
        <FormPostTags
          formik={managed.formik}
          reactive={false}
          validationRules={managed.validationRules}
          nsfwLocked={managed.nsfwLocked}
          mode={"label"}
        />
        <FormMoreOptions formik={managed.formik} />
        {managed.formik.values.addComment && (
          <FormAutoCommentInput formik={managed.formik} />
        )}
        {managed.formik.values.postDeletionEnabled && (
          <FormPostDeletionOptions formik={managed.formik} />
        )}
      </Stack>
    </DialogBox>
  );
}
