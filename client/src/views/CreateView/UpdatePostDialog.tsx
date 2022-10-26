import { Stack } from "@chakra-ui/react";
import React from "react";
import * as Yup from "yup";
import DialogBox from "../../components/DialogBox";
import {
  CreateStandalonePostSchema,
  createStandalonePostSchema,
} from "../../model/standalone";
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
      title="LOLS"
      isOpen={true}
      onClose={() => {}}
      modalProps={{ size: "3xl" }}
    >
      <CreatePostViewBase initialValues={props.initialValues}>
        {(
          formik,
          onContextChange,
          subredditLoading,
          validationRules,
          timezone
        ) => {
          return (
            <Stack>
              <FormRedditAccountSelect
                formik={formik}
                changeContext={onContextChange}
                subredditLoading={subredditLoading}
              />
            </Stack>
          );
        }}
      </CreatePostViewBase>
    </DialogBox>
  );
}
