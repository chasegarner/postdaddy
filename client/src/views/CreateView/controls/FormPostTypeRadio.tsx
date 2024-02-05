import React from "react";
import { FiFileText, FiImage, FiLink } from "react-icons/fi";
import {
  RadioButton,
  RadioButtonGroup,
} from "../../../components/RadioButtonGroup";
import { RedditPostValidationRules } from "../../../model/validation";
import { CreateStandalonePostState } from "../../../model/standalone";
import { FormikProps } from "formik";

type FormikWithTypeField = Pick<CreateStandalonePostState, "type">;

interface Props<T extends FormikWithTypeField> {
  formik: FormikProps<T>;
  validationRules: RedditPostValidationRules | undefined;
  reactive: boolean;
  fullWidth?: boolean;
}

export function FormPostTypeRadio<T extends FormikWithTypeField>(
  props: Props<T>,
) {
  return (
    <RadioButtonGroup
      defaultValue="link"
      fullWidth={props.fullWidth ?? false}
      id="type"
      size="md"
      {...props.formik.getFieldProps("type")}
      onChange={(updatedValue) => {
        if (
          !props.reactive ||
          (updatedValue === "text" &&
            (props.validationRules?.text_enabled ?? true)) ||
          (updatedValue === "media" &&
            (props.validationRules?.links_enabled ?? true)) ||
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
      <RadioButton
        isDisabled={
          props.reactive && props.validationRules?.links_enabled === false
        }
        leftIcon={<FiImage />}
        value="media"
      >
        Media
      </RadioButton>
    </RadioButtonGroup>
  );
}
