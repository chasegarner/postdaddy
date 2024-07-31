import {
  FormControl,
  FormErrorMessage,
  FormLabel,
  Textarea,
} from "@chakra-ui/react";
import React from "react";
import { RedditPostValidationRules } from "@/model/validation";
import { CreateStandalonePostState } from "@/model/standalone";
import { FormikProps } from "formik";
import { RichTextEditor } from "@/components/editor/RichTextEditor";

type FormikWithTextField = Pick<CreateStandalonePostState, "text">;

interface Props<T extends FormikWithTextField> {
  formik: FormikProps<T>;
  validationRules: RedditPostValidationRules | undefined;
  reactive: boolean;
  mode: "label" | "placeholder";
}

export function FormTextBodyInput<T extends FormikWithTextField>(
  props: Props<T>,
) {
  const textMode = props.validationRules?.text_body_mode;
  const placeholderValue =
    textMode === undefined ? "Text" : placeholderValuesForTextMode[textMode];

  return (
    <FormControl
      isInvalid={
        props.formik.touched.text === true &&
        props.formik.errors.text !== undefined
      }
    >
      {props.mode === "label" && (
        <FormLabel htmlFor="text" userSelect="none">
          Post Content
        </FormLabel>
      )}
      <RichTextEditor />
      <Textarea
        backgroundColor="bg-surface"
        id="text"
        isDisabled={props.reactive && textMode === "title_only"}
        {...props.formik.getFieldProps("text")}
        placeholder={
          props.mode === "placeholder" ? placeholderValue : undefined
        }
      />
      <FormErrorMessage>{props.formik.errors.text as string}</FormErrorMessage>
    </FormControl>
  );
}

const placeholderValuesForTextMode: Record<
  RedditPostValidationRules["text_body_mode"],
  string
> = {
  optional: "Text (optional)",
  required: "Text (required)",
  title_only: "Text not allowed",
};
