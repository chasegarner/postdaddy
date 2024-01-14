import {
  Checkbox,
  CheckboxGroup,
  FormControl,
  FormLabel,
  Stack,
  Tooltip,
} from "@chakra-ui/react";
import React from "react";
import { RedditPostValidationRules } from "../../../model/validation";
import { FormikType } from "../shared";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  formik: FormikType;
  validationRules: RedditPostValidationRules | undefined;
  reactive: boolean;
  nsfwLocked: boolean;
  mode: "label" | "placeholder";
}

export function FormPostTags(props: Props) {
  const isDesktop = useIsDesktop();
  return (
    <FormControl>
      {props.mode === "label" && (
        <FormLabel userSelect="none">Post Tags</FormLabel>
      )}
      <CheckboxGroup>
        <Stack
          backgroundColor="bg-surface"
          borderRadius="lg"
          borderWidth="1px"
          direction={isDesktop ? "row" : "column"}
          padding={4}
          spacing="5"
        >
          <Stack direction={{ base: "column", md: "row" }} spacing="5">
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
              label={props.formik.errors.spoilers}
            >
              <span>
                <Checkbox
                  isChecked={props.formik.values.spoilers}
                  isDisabled={
                    props.reactive &&
                    props.validationRules?.spoilers_enabled === false
                  }
                  isInvalid={
                    !props.reactive &&
                    props.formik.errors.spoilers !== undefined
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
          </Stack>
          <Stack direction={{ base: "column", md: "row" }} spacing="5">
            <Tooltip
              isDisabled={
                props.reactive ||
                props.formik.errors.originalContent === undefined
              }
              label={props.formik.errors.originalContent}
            >
              <span>
                <Checkbox
                  isChecked={props.formik.values.originalContent}
                  isDisabled={
                    props.reactive &&
                    (props.validationRules?.original_content_enabled ===
                      false ||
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
        </Stack>
      </CheckboxGroup>
    </FormControl>
  );
}
