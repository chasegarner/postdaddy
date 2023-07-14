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
      <FormLabel userSelect={"none"} htmlFor="text">
        Post Content
      </FormLabel>
      <Textarea
        id="text"
        backgroundColor={"bg-surface"}
        isDisabled={
          props.reactive &&
          props.validationRules?.text_body_mode === "title_only"
        }
        {...props.formik.getFieldProps("text")}
      ></Textarea>
      <FormErrorMessage>{props.formik.errors.text as string}</FormErrorMessage>
    </FormControl>
  );
}
