import {
  Flex,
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
import { FormikType } from "../shared";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  formik: FormikType;
}

export function FormPostDeletionOptions(props: Props) {
  const isDesktop = useIsDesktop();
  return (
    <Flex direction="column">
      <FormLabel userSelect="none">Auto-Deletion Options</FormLabel>
      <Stack
        backgroundColor="bg-surface"
        borderRadius="lg"
        borderWidth="1px"
        direction={isDesktop ? "row" : "column"}
        padding={4}
        spacing="5"
      >
        Hours Until Deletion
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
            {...props.formik.getFieldProps("postDeletionKarmaThresholdEnabled")}
          />
        </FormControl>
      </Stack>
    </Flex>
  );
}
