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
    <Flex direction={"column"}>
      <FormLabel userSelect={"none"}>Auto-Deletion Options</FormLabel>
      <Stack
        borderWidth="1px"
        backgroundColor="bg-surface"
        padding={4}
        spacing={"5"}
        borderRadius="lg"
        direction={isDesktop ? "row" : "column"}
      >
        Hours Until Deletion
        <FormControl display="flex" alignItems="center">
          <FormLabel
            userSelect={"none"}
            whiteSpace={"nowrap"}
            htmlFor="autodeletion-interval-in-hours"
            mb="0"
          >
            Delete post in hours:
          </FormLabel>
          <NumberInput
            id="autodeletion-interval-in-hours"
            min={1}
            max={96}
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
        <FormControl display="flex" alignItems="center">
          <FormLabel
            userSelect={"none"}
            whiteSpace={"nowrap"}
            htmlFor="autodeletion-karma-threshold"
            mb="0"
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
            ml={4}
            id="enable-score-threshold"
            size={"md"}
            isChecked={props.formik.values.postDeletionKarmaThresholdEnabled}
            {...props.formik.getFieldProps("postDeletionKarmaThresholdEnabled")}
          />
        </FormControl>
      </Stack>
    </Flex>
  );
}
