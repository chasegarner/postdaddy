import { Stack } from "@chakra-ui/react";
import React from "react";
import * as Yup from "yup";
import { CreateStandalonePostSchema } from "../../model/standalone";
import { FormRedditAccountSelect } from "./controls/FormRedditAccountSelect";
import { FormSubredditSelect } from "./controls/FormSubredditSelect";
import { FormTitleInput } from "./controls/FormTitleInput";
import { CreatePostViewBase } from "./CreatePostViewBase";

interface Props<T extends CreateStandalonePostSchema> {
  initialValues: Yup.InferType<T>;
}

export function UpdatePostDialogContents<T extends CreateStandalonePostSchema>(
  props: Props<T>
) {
  return (
    <CreatePostViewBase initialValues={props.initialValues}>
      {(managed) => {
        return (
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
          </Stack>
        );
      }}
    </CreatePostViewBase>
  );
}
