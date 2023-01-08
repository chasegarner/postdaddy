import {
  FormControl,
  FormErrorMessage,
  FormLabel,
  Textarea,
} from "@chakra-ui/react";
import React from "react";
import { RedditPostValidationRules } from "../../../model/validation";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
  validationRules: RedditPostValidationRules | undefined;
  reactive: boolean;
}

export function FormTextBodyInput(props: Props) {
  return (
    <FormControl
      isInvalid={
        props.formik.touched.text === true &&
        props.formik.errors.text !== undefined
      }
    >
      <FormLabel htmlFor="content">Post Content</FormLabel>
      <Textarea
        id="content"
        backgroundColor={"bg-surface"}
        isDisabled={
          props.reactive &&
          props.validationRules?.subreddit.text_body_mode === "title_only"
        }
        {...props.formik.getFieldProps("content")}
      ></Textarea>
      <FormErrorMessage>{props.formik.errors.text as string}</FormErrorMessage>
    </FormControl>
  );
}
