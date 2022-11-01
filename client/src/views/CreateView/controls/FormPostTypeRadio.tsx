import React from "react";
import { FiFileText, FiImage, FiLink } from "react-icons/fi";
import {
  RadioButton,
  RadioButtonGroup,
} from "../../../components/RadioButtonGroup";
import { RedditPostValidationRules } from "../../../model/validation";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
  validationRules: RedditPostValidationRules | undefined;
  reactive: boolean;
}

export function FormPostTypeRadio(props: Props) {
  return (
    <RadioButtonGroup
      id="type"
      defaultValue="link"
      size={"md"}
      {...props.formik.getFieldProps("type")}
      onChange={(updatedValue) => {
        if (
          !props.reactive ||
          (updatedValue === "text" &&
            (props.validationRules?.subreddit.text_enabled ?? true)) ||
          (updatedValue === "image" &&
            (props.validationRules?.subreddit.images_enabled ?? true)) ||
          (updatedValue === "link" &&
            (props.validationRules?.subreddit.links_enabled ?? true))
        ) {
          props.formik.setFieldValue("type", updatedValue, true);
        }
      }}
    >
      <RadioButton
        isDisabled={
          props.reactive &&
          props.validationRules?.subreddit.text_enabled === false
        }
        leftIcon={<FiFileText />}
        value="text"
      >
        Text
      </RadioButton>
      <RadioButton
        isDisabled={
          props.reactive &&
          props.validationRules?.subreddit.links_enabled === false
        }
        leftIcon={<FiLink />}
        value="link"
      >
        Link
      </RadioButton>
      <RadioButton
        isDisabled={
          props.reactive &&
          props.validationRules?.subreddit.images_enabled === false
        }
        leftIcon={<FiImage />}
        value="image"
      >
        Image
      </RadioButton>
    </RadioButtonGroup>
  );
}
