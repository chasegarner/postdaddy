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
  hideMedia?: boolean;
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
            (props.validationRules?.text_enabled ?? true)) ||
          (updatedValue === "media" &&
            (props.validationRules?.images_enabled ?? true)) ||
          (updatedValue === "link" &&
            (props.validationRules?.links_enabled ?? true))
        ) {
          props.formik.setFieldValue("type", updatedValue, true);
        }
      }}
    >
      <RadioButton
        isDisabled={
          props.reactive && props.validationRules?.text_enabled === false
        }
        leftIcon={<FiFileText />}
        value="text"
      >
        Text
      </RadioButton>
      <RadioButton
        isDisabled={
          props.reactive && props.validationRules?.links_enabled === false
        }
        leftIcon={<FiLink />}
        value="link"
      >
        Link
      </RadioButton>
      {props.hideMedia !== true && (
        <RadioButton
          isDisabled={
            props.reactive && props.validationRules?.images_enabled === false
          }
          leftIcon={<FiImage />}
          value="media"
        >
          Media
        </RadioButton>
      )}
    </RadioButtonGroup>
  );
}
