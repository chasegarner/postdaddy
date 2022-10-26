import {
  Checkbox,
  CheckboxGroup,
  FormControl,
  FormLabel,
  Stack,
} from "@chakra-ui/react";
import React from "react";
import { RedditPostValidationRules } from "../../../model/validation";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
  validationRules: RedditPostValidationRules | undefined;
}

export function FormPostTags(props: Props) {
  return (
    <FormControl>
      <FormLabel>Post Tags</FormLabel>
      <CheckboxGroup>
        <Stack
          borderWidth="1px"
          backgroundColor="bg-surface"
          padding={4}
          spacing={"5"}
          borderRadius="lg"
          direction={{ base: "row" }}
        >
          <Stack spacing={"5"} direction={{ base: "column", md: "row" }}>
            <Checkbox
              size={"md"}
              isChecked={props.formik.values.nsfw}
              onChange={(event) =>
                props.formik.setFieldValue("nsfw", event.target.checked)
              }
            >
              NSFW
            </Checkbox>
            <Checkbox
              size={"md"}
              isChecked={props.formik.values.spoilers}
              isDisabled={
                props.validationRules?.subreddit.spoilers_enabled === false ??
                false
              }
              onChange={(event) =>
                props.formik.setFieldValue("spoilers", event.target.checked)
              }
            >
              Spoilers
            </Checkbox>
          </Stack>
          <Stack spacing={"5"} direction={{ base: "column", md: "row" }}>
            <Checkbox
              size={"md"}
              isChecked={props.formik.values.originalContent}
              isDisabled={
                (props.validationRules?.subreddit.original_content_enabled ===
                  false ||
                  props.validationRules?.subreddit.original_content_required ===
                    true) ??
                false
              }
              onChange={(event) =>
                props.formik.setFieldValue(
                  "originalContent",
                  event.target.checked
                )
              }
            >
              OC
            </Checkbox>
          </Stack>
        </Stack>
      </CheckboxGroup>
    </FormControl>
  );
}
