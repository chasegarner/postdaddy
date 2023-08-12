import {
  FormControl,
  FormErrorMessage,
  FormHelperText,
  FormLabel,
  Stack,
} from "@chakra-ui/react";
import React from "react";
import { Minute, TimeSelect } from "../../../components/TimeSelect";
import { FormikType } from "../shared";
import { OptimalTimesPicker } from "./OptimalTimesPicker";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  formik: FormikType;
  timezone: string | undefined;
  use24HourTime: boolean;
  lastSubreddit: string | undefined;
}

export function FormTimeInput(props: Props) {
  const isDesktop = useIsDesktop();
  const [bestTimeSelected, setBestTimeSelected] = React.useState(false);

  React.useEffect(() => {
    setBestTimeSelected(false);
  }, [props.lastSubreddit, props.formik.values.day]);

  async function onTimeChange(
    hour: number | undefined,
    minute: number | undefined,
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
      {isDesktop && <FormLabel userSelect={"none"}>&nbsp;</FormLabel>}
      <Stack
        spacing={isDesktop ? undefined : 4}
        direction={isDesktop ? "row" : "column"}
        justify={"center"}
      >
        <TimeSelect
          flex={1}
          twentyFourHour={props.use24HourTime}
          hour={props.formik.values.hour}
          minute={props.formik.values.minute as Minute}
          onTimeChange={(hour, minute) => {
            onTimeChange(hour, minute);
            setBestTimeSelected(false);
          }}
        />
        <OptimalTimesPicker
          date={props.formik.values.day}
          subreddit={props.lastSubreddit}
          bestTimeUsed={bestTimeSelected}
          currentHour={props.formik.values.hour}
          currentMinute={props.formik.values.minute}
          onTimeChange={(hour, minute) => {
            onTimeChange(hour, minute);
            setBestTimeSelected(true);
          }}
          buttonProps={{
            width: "100%",
          }}
        />
      </Stack>
      <FormErrorMessage>
        {(props.formik.errors.hour ?? props.formik.errors.minute) as string}
      </FormErrorMessage>
    </FormControl>
  );
}
