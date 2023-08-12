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
}

export function FormPostTags(props: Props) {
  const isDesktop = useIsDesktop();
  return (
    <FormControl>
      <FormLabel userSelect={"none"}>Post Tags</FormLabel>
      <CheckboxGroup>
        <Stack
          borderWidth="1px"
          backgroundColor="bg-surface"
          padding={4}
          spacing={"5"}
          borderRadius="lg"
          direction={isDesktop ? "row" : "column"}
        >
          <Stack spacing={"5"} direction={{ base: "column", md: "row" }}>
            <Tooltip hasArrow isDisabled>
              <span>
                <Checkbox
                  size={"md"}
                  isChecked={props.formik.values.nsfw}
                  onChange={(event) =>
                    props.formik.setFieldValue("nsfw", event.target.checked)
                  }
                >
                  NSFW
                </Checkbox>
              </span>
            </Tooltip>
            <Tooltip
              hasArrow
              label={props.formik.errors.spoilers}
              isDisabled={
                props.reactive || props.formik.errors.spoilers === undefined
              }
            >
              <span>
                <Checkbox
                  size={"md"}
                  isChecked={props.formik.values.spoilers}
                  isInvalid={
                    !props.reactive &&
                    props.formik.errors.spoilers !== undefined
                  }
                  isDisabled={
                    props.reactive &&
                    props.validationRules?.spoilers_enabled === false
                  }
                  onChange={(event) =>
                    props.formik.setFieldValue("spoilers", event.target.checked)
                  }
                >
                  Spoilers
                </Checkbox>
              </span>
            </Tooltip>
          </Stack>
          <Stack spacing={"5"} direction={{ base: "column", md: "row" }}>
            <Tooltip
              hasArrow
              label={props.formik.errors.originalContent}
              isDisabled={
                props.reactive ||
                props.formik.errors.originalContent === undefined
              }
            >
              <span>
                <Checkbox
                  size={"md"}
                  isInvalid={
                    !props.reactive &&
                    props.formik.errors.originalContent !== undefined
                  }
                  isChecked={props.formik.values.originalContent}
                  isDisabled={
                    props.reactive &&
                    (props.validationRules?.original_content_enabled ===
                      false ||
                      props.validationRules?.original_content_required === true)
                  }
                  onChange={(event) =>
                    props.formik.setFieldValue(
                      "originalContent",
                      event.target.checked,
                    )
                  }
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
