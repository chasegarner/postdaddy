import {
  Checkbox,
  CheckboxGroup,
  FormControl,
  FormLabel,
  Stack,
  StackProps,
  Tooltip,
} from "@chakra-ui/react";
import React from "react";
import { RedditPostValidationRules } from "../../../model/validation";
import { CreateStandalonePostState } from "../../../model/standalone";
import { FormikProps } from "formik";

type FormikWithPostTags = Pick<
  CreateStandalonePostState,
  "nsfw" | "spoilers" | "originalContent"
>;

interface Props<T extends FormikWithPostTags> {
  formik: FormikProps<T>;
  validationRules: RedditPostValidationRules | undefined;
  reactive: boolean;
  nsfwLocked: boolean;
  mode: "label" | "placeholder";
  stackProps?: StackProps;
}

export function FormPostTags<T extends FormikWithPostTags>(props: Props<T>) {
  return (
    <FormControl>
      {props.mode === "label" && (
        <FormLabel userSelect="none">Post Tags</FormLabel>
      )}
      <CheckboxGroup>
        <Stack
          direction={{ base: "column", md: "row" }}
          spacing="4"
          {...props.stackProps}
        >
          <Tooltip
            isDisabled={!props.nsfwLocked}
            label="The content you're uploading is NSFW."
          >
            <span>
              <Checkbox
                isDisabled={props.nsfwLocked}
                isChecked={props.formik.values.nsfw}
                onChange={(event) =>
                  props.formik.setFieldValue("nsfw", event.target.checked)
                }
                size="md"
              >
                NSFW
              </Checkbox>
            </span>
          </Tooltip>
          <Tooltip
            isDisabled={
              props.reactive || props.formik.errors.spoilers === undefined
            }
            label={props.formik.errors.spoilers as string}
          >
            <span>
              <Checkbox
                isChecked={props.formik.values.spoilers}
                isDisabled={
                  props.reactive &&
                  props.validationRules?.spoilers_enabled === false
                }
                isInvalid={
                  !props.reactive && props.formik.errors.spoilers !== undefined
                }
                onChange={(event) =>
                  props.formik.setFieldValue("spoilers", event.target.checked)
                }
                size="md"
              >
                Spoilers
              </Checkbox>
            </span>
          </Tooltip>
          <Tooltip
            isDisabled={
              props.reactive ||
              props.formik.errors.originalContent === undefined
            }
            label={props.formik.errors.originalContent as string}
          >
            <span>
              <Checkbox
                isChecked={props.formik.values.originalContent}
                isDisabled={
                  props.reactive &&
                  (props.validationRules?.original_content_enabled === false ||
                    props.validationRules?.original_content_required === true)
                }
                isInvalid={
                  !props.reactive &&
                  props.formik.errors.originalContent !== undefined
                }
                onChange={(event) =>
                  props.formik.setFieldValue(
                    "originalContent",
                    event.target.checked,
                  )
                }
                size="md"
              >
                Original Content (OC)
              </Checkbox>
            </span>
          </Tooltip>
        </Stack>
      </CheckboxGroup>
    </FormControl>
  );
}
