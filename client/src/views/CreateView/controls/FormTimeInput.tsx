import {
  FormControl,
  FormErrorMessage,
  FormHelperText,
  FormLabel,
  HStack,
} from "@chakra-ui/react";
import React from "react";
import { TimeSelect } from "../../../components/TimeSelect";
import { FormikType } from "../shared";
import { OptimalTimesPicker } from "./OptimalTimesPicker";

interface Props {
  formik: FormikType;
  timezone: string | undefined;
  use24HourTime: boolean;
  lastSubreddit: string | undefined;
}

export function FormTimeInput(props: Props) {
  async function onTimeChange(
    hour: number | undefined,
    minute: number | undefined
  ) {
    await props.formik.setFieldValue("hour", hour, true);
    await props.formik.setFieldValue("minute", minute, true);
    props.formik.setFieldTouched("hour", true, false);
    props.formik.setFieldTouched("minute", true, false);
  }

  return (
    <FormControl
      isInvalid={
        (props.formik.touched.hour && props.formik.errors.hour !== undefined) ||
        (props.formik.touched.minute &&
          props.formik.errors.minute !== undefined)
      }
    >
      <FormLabel>Time</FormLabel>
      <HStack>
        <TimeSelect
          flex={1}
          twentyFourHour={props.use24HourTime}
          hour={props.formik.values.hour}
          minute={props.formik.values.minute}
          onTimeChange={onTimeChange}
        />
        <OptimalTimesPicker
          date={props.formik.values.day}
          subreddit={props.lastSubreddit}
          onTimeChange={onTimeChange}
        />
      </HStack>
      <FormHelperText>
        Using timezone{" "}
        {props.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone}
      </FormHelperText>
      <FormErrorMessage>
        {(props.formik.errors.hour ?? props.formik.errors.minute) as string}
      </FormErrorMessage>
    </FormControl>
  );
}
