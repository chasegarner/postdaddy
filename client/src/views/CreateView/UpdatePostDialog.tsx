import { Stack } from "@chakra-ui/react";
import React from "react";
import * as Yup from "yup";
import { ManagableDialogProps } from "../../components/ActionDialog";
import DialogBox from "../../components/DialogBox";
import { CreateStandalonePostSchema } from "../../model/standalone";
import { FormAutoCommentInput } from "./controls/FormAutoCommentInput";
import { FormDateInput } from "./controls/FormDateInput";
import { FormLinkInput } from "./controls/FormLinkInput";
import { FormMoreOptions } from "./controls/FormMoreOptions";
import { FormPostDeletionOptions } from "./controls/FormPostDeletionOptions";
import { FormPostFlair } from "./controls/FormPostFlair";
import { FormPostTags } from "./controls/FormPostTags";
import { FormRedditAccountSelect } from "./controls/FormRedditAccountSelect";
import { FormSubredditSelect } from "./controls/FormSubredditSelect";
import { FormTextBodyInput } from "./controls/FormTextBodyInput";
import { FormTimeInput } from "./controls/FormTimeInput";
import { FormTitleInput } from "./controls/FormTitleInput";
import { CreatePostViewBase } from "./CreatePostViewBase";

export interface UpdatePostDialogContentsProps<
  T extends CreateStandalonePostSchema
> {
  initialValues: Yup.InferType<T>;
}

type Props<T extends CreateStandalonePostSchema> =
  UpdatePostDialogContentsProps<T> & ManagableDialogProps;

export function UpdatePostDialogContents<T extends CreateStandalonePostSchema>(
  props: Props<T>
) {
  return (
    <CreatePostViewBase initialValues={props.initialValues} startTouched={true}>
      {(managed) => {
        return (
          <DialogBox
            title="Update Post"
            isOpen={props.isOpen}
            onClose={props.onClose}
            okButtonTitle="Update Post"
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
              <FormTitleInput formik={managed.formik} />
              {managed.formik.values.type === "text" && (
                <FormTextBodyInput
                  formik={managed.formik}
                  validationRules={managed.validationRules}
                />
              )}
              {managed.formik.values.type === "link" && (
                <FormLinkInput formik={managed.formik} />
              )}
              {managed.linkFlair && managed.linkFlair.length > 0 && (
                <FormPostFlair
                  formik={managed.formik}
                  linkFlair={managed.linkFlair}
                />
              )}
              <FormDateInput
                formik={managed.formik}
                timezone={managed.timezone}
              />
              <FormTimeInput
                formik={managed.formik}
                timezone={managed.timezone}
                use24HourTime={managed.use24HourTime}
              />
              <FormPostTags
                formik={managed.formik}
                validationRules={managed.validationRules}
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
      }}
    </CreatePostViewBase>
  );
}
