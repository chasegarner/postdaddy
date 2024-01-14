import {
  FormControl,
  FormErrorMessage,
  FormLabel,
  Stack,
  useBreakpointValue,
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
  const isDesktop = useBreakpointValue({ base: false, lg: true });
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
      {isDesktop && <FormLabel userSelect="none">&nbsp;</FormLabel>}
      <Stack
        direction={isDesktop ? "row" : "column"}
        justify="center"
        spacing={isDesktop ? undefined : 4}
      >
        <TimeSelect
          flex={1}
          hour={props.formik.values.hour}
          minute={props.formik.values.minute as Minute}
          onTimeChange={(hour, minute) => {
            onTimeChange(hour, minute);
            setBestTimeSelected(false);
          }}
          twentyFourHour={props.use24HourTime}
        />
        <OptimalTimesPicker
          bestTimeUsed={bestTimeSelected}
          buttonProps={{
            width: "100%",
          }}
          currentHour={props.formik.values.hour}
          currentMinute={props.formik.values.minute}
          date={props.formik.values.day}
          onTimeChange={(hour, minute) => {
            onTimeChange(hour, minute);
            setBestTimeSelected(true);
          }}
          subreddit={props.lastSubreddit}
        />
      </Stack>
      <FormErrorMessage>
        {(props.formik.errors.hour ?? props.formik.errors.minute) as string}
      </FormErrorMessage>
    </FormControl>
  );
}
