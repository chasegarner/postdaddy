import { Stack, useToast } from "@chakra-ui/react";
import React from "react";
import * as Yup from "yup";
import { ApiErrorType, AsyncApiResponse } from "../../api/base";
import { UpdatePendingPostResponse } from "../../api/bulk";
import { CreateStandalonePostPayload } from "../../api/post";
import { LinkFlair } from "../../api/subreddits";
import { ManagableDialogProps } from "../../components/ActionDialog";
import { DialogBox } from "../../components/DialogBox";
import { showApiError } from "../../context/NotificationContext";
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
import { CreatePostViewBase } from "./CreatePostViewBase";
import { buildCreatePostRequestFromFormState } from "./shared";

export interface UpdatePostDialogContentsProps<
  T extends CreateStandalonePostSchema
> {
  initialValues: Yup.InferType<T>;
  initialFlair: LinkFlair | null;
  index: number;
  updateRow: (
    payload: CreateStandalonePostPayload,
    index: number
  ) => AsyncApiResponse<UpdatePendingPostResponse>;
}

type Props<T extends CreateStandalonePostSchema> =
  UpdatePostDialogContentsProps<T> & ManagableDialogProps;

export function UpdatePostDialogContents<T extends CreateStandalonePostSchema>(
  props: Props<T>
) {
  const toast = useToast();
  const [loading, setLoading] = React.useState(false);
  const [flair, setFlair] = React.useState<LinkFlair | null>(
    props.initialFlair
  );

  async function updatePost(
    state: CreateStandalonePostState,
    validationRules: RedditPostValidationRules,
    newFlair: LinkFlair | null
  ) {
    setLoading(true);

    const payload = buildCreatePostRequestFromFormState(
      state,
      validationRules,
      "UTC"
    );

    const [success, response] = await props.updateRow(payload, props.index);

    if (success) {
      props.onClose();
    } else {
      showApiError(toast, "Failed to update pending post.", response);
    }

    setLoading(false);
  }

  return (
    <CreatePostViewBase
      initialValues={props.initialValues}
      startTouched={true}
      formAutoRespondsToValidationRules={false}
    >
      {(managed) => {
        return (
          <DialogBox
            title="Update Post"
            isOpen={props.isOpen}
            onClose={props.onClose}
            okButtonTitle="Update Post"
            okButtonAction={async () => {
              if (managed.validationRules === undefined) {
                return;
              }
              await updatePost(
                managed.formik.values,
                managed.validationRules,
                flair
              );
            }}
            okButtonProps={{
              isDisabled:
                !managed.formik.isValid ||
                managed.validationRules === undefined,
            }}
            awaiting={loading}
            modalProps={{ size: "3xl" }}
          >
            <Stack>
              <FormRedditAccountSelect
                formik={managed.formik}
                changeContext={managed.onContextChange}
                subredditLoading={managed.subredditLoading}
              />
              <FormSubredditSelect
                formik={managed.formik}
                subredditLoading={managed.subredditLoading}
                changeContext={managed.onContextChange}
                subredditError={managed.subredditError}
                clearSubredditError={managed.clearSubredditError}
                lastSubreddit={managed.lastSubreddit}
              />
              <FormPostTypeRadio
                formik={managed.formik}
                validationRules={managed.validationRules}
                reactive={false}
                hideMedia={true}
              />
              <FormTitleInput formik={managed.formik} />
              {managed.formik.values.type === "text" && (
                <FormTextBodyInput
                  formik={managed.formik}
                  validationRules={managed.validationRules}
                  reactive={false}
                />
              )}
              {managed.formik.values.type === "link" && (
                <FormLinkInput formik={managed.formik} />
              )}
              <FormPostFlair
                formik={managed.formik}
                linkFlair={managed.linkFlair}
                onSelect={(flair) => setFlair(flair ?? null)}
              />
              <FormDateInput
                formik={managed.formik}
                timezone={managed.timezone}
              />
              <FormTimeInput
                formik={managed.formik}
                timezone={managed.timezone}
                use24HourTime={managed.use24HourTime}
                lastSubreddit={managed.lastSubreddit}
              />
              <FormPostTags
                formik={managed.formik}
                validationRules={managed.validationRules}
                reactive={false}
              />
              <FormMoreOptions formik={managed.formik} />
              {managed.formik.values.addComment && (
                <FormAutoCommentInput formik={managed.formik} />
              )}
              {managed.formik.values.postDeletionEnabled && (
                <FormPostDeletionOptions formik={managed.formik} />
              )}
            </Stack>
            {/* {JSON.stringify(managed.formik.errors)} */}
          </DialogBox>
        );
      }}
    </CreatePostViewBase>
  );
}
