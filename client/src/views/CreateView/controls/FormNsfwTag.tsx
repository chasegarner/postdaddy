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
import { StandalonePostState } from "../../../model/standalone";
import { FormikProps } from "formik";

type FormikWithNsfwTag = Pick<StandalonePostState, "nsfw">;

interface Props<T extends FormikWithNsfwTag> {
  formik: FormikProps<T>;
  nsfwLocked: boolean;
  mode: "label" | "placeholder";
  stackProps?: StackProps;
}

export function FormNsfwTag<T extends FormikWithNsfwTag>(props: Props<T>) {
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
        </Stack>
      </CheckboxGroup>
    </FormControl>
  );
}
