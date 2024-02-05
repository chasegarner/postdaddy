import {
  Collapse,
  Divider,
  FormControl,
  FormLabel,
  NumberDecrementStepper,
  NumberIncrementStepper,
  NumberInput,
  NumberInputField,
  NumberInputStepper,
  Stack,
  Switch,
} from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "../../../hooks/desktop";
import { CreateStandalonePostState } from "../../../model/standalone";
import { FormikProps } from "formik";

type FormikWithAutoDeletionFields = Pick<
  CreateStandalonePostState,
  | "autodeletionIntervalInHours"
  | "autodeletionKarmaThreshold"
  | "postDeletionEnabled"
  | "postDeletionKarmaThresholdEnabled"
>;

interface Props<T extends FormikWithAutoDeletionFields> {
  formik: FormikProps<T>;
}

export function FormPostAutoDeletion<T extends FormikWithAutoDeletionFields>(
  props: Props<T>,
) {
  const isDesktop = useIsDesktop();

  return (
    <Stack
      spacing={0}
      backgroundColor="bg-surface"
      borderRadius="lg"
      borderWidth="1px"
    >
      <Stack direction={isDesktop ? "row" : "column"} spacing="5" p={4}>
        <OptionFormControl>
          <FormLabel htmlFor="enable-post-deletion" mb="0" userSelect="none">
            Use Automatic Post Deletion
          </FormLabel>
          <Switch
            id="enable-post-deletion"
            isChecked={props.formik.values.postDeletionEnabled}
            size="md"
            {...props.formik.getFieldProps("postDeletionEnabled")}
          />
        </OptionFormControl>
      </Stack>
      <Collapse animateOpacity in={props.formik.values.postDeletionEnabled}>
        <Divider />
        <Stack direction={isDesktop ? "row" : "column"} spacing="5" padding={4}>
          <FormControl alignItems="center" display="flex">
            <FormLabel
              htmlFor="autodeletion-interval-in-hours"
              mb="0"
              userSelect="none"
              whiteSpace="nowrap"
            >
              Delete post in hours:
            </FormLabel>
            <NumberInput
              id="autodeletion-interval-in-hours"
              max={96}
              min={1}
              {...props.formik.getFieldProps("autodeletionIntervalInHours")}
              onChange={async (strVal, intVal) =>
                await props.formik.setFieldValue(
                  "autodeletionIntervalInHours",
                  intVal,
                  false,
                )
              }
            >
              <NumberInputField />
              <NumberInputStepper>
                <NumberIncrementStepper />
                <NumberDecrementStepper />
              </NumberInputStepper>
            </NumberInput>
          </FormControl>
          <FormControl alignItems="center" display="flex">
            <FormLabel
              htmlFor="autodeletion-karma-threshold"
              mb="0"
              userSelect="none"
              whiteSpace="nowrap"
            >
              If score is below:
            </FormLabel>
            <NumberInput
              id="autodeletion-karma-threshold"
              isDisabled={
                props.formik.values.postDeletionKarmaThresholdEnabled !== true
              }
              min={1}
              {...props.formik.getFieldProps("autodeletionKarmaThreshold")}
              onChange={async (strVal, intVal) =>
                await props.formik.setFieldValue(
                  "autodeletionKarmaThreshold",
                  intVal,
                  false,
                )
              }
            >
              <NumberInputField />
              <NumberInputStepper>
                <NumberIncrementStepper />
                <NumberDecrementStepper />
              </NumberInputStepper>
            </NumberInput>
            <Switch
              id="enable-score-threshold"
              isChecked={props.formik.values.postDeletionKarmaThresholdEnabled}
              ml={4}
              size="md"
              {...props.formik.getFieldProps(
                "postDeletionKarmaThresholdEnabled",
              )}
            />
          </FormControl>
        </Stack>
      </Collapse>
    </Stack>
  );
}

function OptionFormControl({ children }: { children: React.ReactNode }) {
  return (
    <FormControl
      alignItems="center"
      display="flex"
      justifyContent={"space-between"}
    >
      {children}
    </FormControl>
  );
}
