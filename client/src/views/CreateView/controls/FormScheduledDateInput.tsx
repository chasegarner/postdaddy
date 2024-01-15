import { Divider, FormLabel, Stack } from "@chakra-ui/react";
import React from "react";
import { FormDateInput } from "./FormDateInput";
import { FormTimeInput } from "./FormTimeInput";
import { FormikType } from "../shared";

type Props = {
  formik: FormikType;
  timezone: string | undefined;
  use24HourTime: boolean;
  lastSubreddit: string | undefined;
  singleRow: boolean;
};

export function FormScheduledDateInput(props: Props) {
  return (
    <Stack
      spacing={0}
      backgroundColor="bg-surface"
      borderRadius="lg"
      borderWidth="1px"
    >
      <Stack padding={4} spacing={5}>
        <FormLabel mb="0" userSelect="none">
          Post Date (
          {props.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone})
        </FormLabel>
      </Stack>
      <Divider />
      <Stack padding={4} spacing={5}>
        <Stack
          direction={props.singleRow === true ? "row" : "column"}
          spacing={4}
        >
          <FormDateInput formik={props.formik} timezone={props.timezone} />
          <FormTimeInput
            formik={props.formik}
            lastSubreddit={props.lastSubreddit}
            timezone={props.timezone}
            use24HourTime={props.use24HourTime}
          />
        </Stack>
      </Stack>
    </Stack>
  );
}
