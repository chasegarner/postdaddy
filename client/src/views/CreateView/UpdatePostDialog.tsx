import { Stack } from "@chakra-ui/react";
import React from "react";
import * as Yup from "yup";
import DialogBox from "../../components/DialogBox";
import { CreateStandalonePostSchema } from "../../model/standalone";
import { FormRedditAccountSelect } from "./controls/FormRedditAccountSelect";
import { CreatePostViewBase } from "./CreatePostViewBase";

interface Props<T extends CreateStandalonePostSchema> {
  initialValues: Yup.InferType<T>;
}

export function UpdatePostDialog<T extends CreateStandalonePostSchema>(
  props: Props<T>
) {
  return (
    <DialogBox
      title="Edit Imported Post"
      isOpen={true}
      onClose={() => {}}
      modalProps={{ size: "3xl" }}
    >
      <CreatePostViewBase initialValues={props.initialValues}>
        {(managed) => {
          return (
            <Stack>
              <FormRedditAccountSelect
                formik={managed.formik}
                changeContext={managed.onContextChange}
                subredditLoading={managed.subredditLoading}
              />
            </Stack>
          );
        }}
      </CreatePostViewBase>
    </DialogBox>
  );
}
