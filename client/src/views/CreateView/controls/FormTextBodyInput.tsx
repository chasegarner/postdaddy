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
      <FormLabel htmlFor="text" userSelect="none">
        Post Content
      </FormLabel>
      <Textarea
        backgroundColor="bg-surface"
        id="text"
        isDisabled={
          props.reactive &&
          props.validationRules?.text_body_mode === "title_only"
        }
        {...props.formik.getFieldProps("text")}
      />
      <FormErrorMessage>{props.formik.errors.text as string}</FormErrorMessage>
    </FormControl>
  );
}
