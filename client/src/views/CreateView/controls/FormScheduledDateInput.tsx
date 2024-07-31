import { Divider, FormLabel, Stack } from "@chakra-ui/react";
import React from "react";
import { FormDateInput } from "./FormDateInput";
import { FormTimeInput } from "./FormTimeInput";
import { FormikProps } from "formik";
import { CreateStandalonePostState } from "@/model/standalone";
import { PostWarningStack } from "./PostWarningStack";
import { PostWarning } from "@/api/warnings";

type FormikWithSubredditAndDateFields = Pick<
  CreateStandalonePostState,
  "subreddit" | "day" | "hour" | "minute"
>;

type Props<T extends FormikWithSubredditAndDateFields> = {
  formik: FormikProps<T>;
  timezone: string | undefined;
  use24HourTime: boolean;
  singleRow: boolean;
  accountName: string;
  subredditName: string;
  warnings: PostWarning[] | undefined;
};

export function FormScheduledDateInput<
  T extends FormikWithSubredditAndDateFields,
>(props: Props<T>) {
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
      <Stack padding={4}>
        <PostWarningStack
          accountName={props.accountName}
          subredditName={props.subredditName}
          warnings={props.warnings}
        />
        <Stack
          direction={props.singleRow === true ? "row" : "column"}
          spacing={4}
        >
          <FormDateInput formik={props.formik} timezone={props.timezone} />
          <FormTimeInput
            formik={props.formik}
            timezone={props.timezone}
            use24HourTime={props.use24HourTime}
          />
        </Stack>
      </Stack>
    </Stack>
  );
}
